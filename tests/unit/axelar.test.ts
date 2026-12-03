import { describe, expect, it } from "bun:test";
import { StrKey, scValToNative } from "@stellar/stellar-sdk";
import { COIN_FILLER, IntentApi, STELLAR_MAINNET_CHAIN_ID } from "@lifi/intent";
import { bytesToHex, decodeFunctionData } from "viem";
import { AXELAR_ORACLE_ABI } from "../../src/lib/abi/axelaroracle";
import {
  AXELAR_NETWORKS,
  STELLAR_TESTNET_ID,
  axelarCorridor,
  findAxelarCorridor,
  stellarContractHex
} from "../../src/lib/axelarNetworks";
import {
  axelarSubmitRoute,
  evmAxelarSubmitData,
  stellarAxelarSubmitArgs,
  type AxelarSubmitRoute
} from "../../src/lib/libraries/axelarSubmit";
import { resolveProductionApi } from "../../src/lib/utils/intentApiEnv";
import {
  buildAxelarGasRequest,
  parseAxelarGasResponse
} from "../../src/lib/libraries/axelarEstimate";

const STELLAR_MAINNET_ID = Number(STELLAR_MAINNET_CHAIN_ID);
const { mainnet } = AXELAR_NETWORKS;
const payload = `0x${"ab".repeat(72)}` as const;
const payer = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 4));

describe("Axelar corridor lookup", () => {
  it("resolves each supported corridor to its network, in either direction", () => {
    expect(axelarCorridor(STELLAR_MAINNET_ID, 8453).network).toBe(mainnet);
    expect(axelarCorridor(8453, STELLAR_MAINNET_ID).network).toBe(mainnet);
  });
  it("has no testnet corridor until testnet runs the 2026-11-30 contracts", () => {
    expect(AXELAR_NETWORKS.testnet.evm).toEqual({});
    expect(findAxelarCorridor(STELLAR_TESTNET_ID, 84532)).toBeUndefined();
    expect(findAxelarCorridor(84532, STELLAR_TESTNET_ID)).toBeUndefined();
  });
  it("rejects pairs that cross networks or have no Stellar side", () => {
    for (const [a, b] of [
      [STELLAR_MAINNET_ID, 84532],
      [STELLAR_TESTNET_ID, 8453],
      [8453, 42161],
      // The Stellar oracle maps no Axelar name for Arbitrum.
      [STELLAR_MAINNET_ID, 42161],
      [STELLAR_MAINNET_ID, STELLAR_TESTNET_ID],
      [STELLAR_MAINNET_ID, STELLAR_MAINNET_ID]
    ]) {
      expect(findAxelarCorridor(a, b)).toBeUndefined();
      expect(() => axelarCorridor(a, b)).toThrow("Unsupported Axelar corridor");
    }
  });
  it("lets the Intent API toggle choose the backend; Default is production on every network", () => {
    // The toggle is network-independent, so corridors (mainnet and testnet alike)
    // follow it exactly like every other route.
    expect(IntentApi.getIntentApiUrl(resolveProductionApi(null))).toBe("https://order.li.fi");
    expect(IntentApi.getIntentApiUrl(resolveProductionApi(true))).toBe("https://order.li.fi");
    expect(IntentApi.getIntentApiUrl(resolveProductionApi(false))).not.toBe("https://order.li.fi");
  });
});

describe("Axelar estimator response", () => {
  it("accepts the live echo, which adds showDetailedFees to the request params", () => {
    const request = buildAxelarGasRequest(STELLAR_MAINNET_ID, 8453, [payload]);
    const response = (params: Record<string, unknown>) => ({
      baseFee: "100",
      executionFeeWithMultiplier: "900",
      totalFee: "1000",
      details: [
        {
          gasLimit: request.gasLimit,
          executeData: request.executeData,
          totalFee: "1000",
          apiResponse: {
            method: "getFees",
            params,
            result: {
              source_token: {
                contract_address: "0x0000000000000000000000000000000000000000",
                decimals: 7
              }
            }
          }
        }
      ]
    });
    expect(
      parseAxelarGasResponse(response({ ...request, showDetailedFees: true }), request, 7)
    ).toBe(1000n);
    expect(() =>
      parseAxelarGasResponse(
        response({ ...request, destinationChain: "arbitrum", showDetailedFees: true }),
        request,
        7
      )
    ).toThrow("differs");
  });
});

describe("EVM Axelar submit encoding", () => {
  it("takes the destination name and the Stellar oracle C-strkey", () => {
    for (const [evmChainId, network] of [[8453, mainnet]] as const) {
      const route = axelarSubmitRoute(
        evmChainId,
        network.stellar.chainId,
        stellarContractHex(network.stellar.oracle)
      );
      const data = evmAxelarSubmitData(route, COIN_FILLER, [payload]);
      expect(data.slice(0, 10)).toBe("0xd5434caa");
      const { args } = decodeFunctionData({ abi: AXELAR_ORACLE_ABI, data });
      expect(args).toEqual([
        network.stellar.axelarName,
        network.stellar.oracle,
        COIN_FILLER,
        [payload],
        `0x${"00".repeat(32)}`,
        0
      ]);
    }
  });
});

describe("Stellar Axelar submit arguments", () => {
  const submit = (route: AxelarSubmitRoute) =>
    stellarAxelarSubmitArgs(route, {
      source: mainnet.stellar.outputSettler,
      payer,
      payloads: [payload],
      gasAmount: 5n
    }).map((value) => scValToNative(value));
  it("takes the destination name and the EVM oracle address string", () => {
    const evm = mainnet.evm[8453]!;
    const args = submit(axelarSubmitRoute(STELLAR_MAINNET_ID, 8453, evm.oracle));
    expect(args.slice(0, 6)).toEqual([
      "base",
      evm.oracle,
      mainnet.stellar.outputSettler,
      [Buffer.from(payload.slice(2), "hex")],
      payer,
      5n
    ]);
    expect(bytesToHex(args[6])).toBe(`0x${"00".repeat(32)}`);
    expect(args[7]).toEqual(["Relayed"]);
  });
  it("rejects an EVM recipient that is not a left-padded address", () => {
    expect(() =>
      submit(axelarSubmitRoute(STELLAR_MAINNET_ID, 8453, `0x${"11".repeat(32)}`))
    ).toThrow("left-padded");
  });
});
