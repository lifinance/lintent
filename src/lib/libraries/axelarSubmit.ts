import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { addressToBytes32, bytes32ToAddress, bytes32ToStellarContract } from "@lifi/intent";
import { encodeFunctionData, hexToBytes } from "viem";
import { AXELAR_ORACLE_ABI } from "$lib/abi/axelaroracle";
import { AXELAR_CHAIN_NAMES, BYTES32_ZERO, axelarCorridor, isStellarChain } from "$lib/config";

/** Where an Axelar proof goes: the order's input chain and its oracle. */
export type AxelarSubmitRoute = {
  destinationChainId: bigint;
  destinationName: string;
  destinationIsStellar: boolean;
  /** Raw 32-byte id: Stellar contract id or left-padded EVM address. */
  recipientOracle: `0x${string}`;
};

export function axelarSubmitRoute(
  sourceChainId: number | bigint,
  destinationChainId: number | bigint,
  recipientOracle: `0x${string}`
): AxelarSubmitRoute {
  axelarCorridor(sourceChainId, destinationChainId);
  return {
    destinationChainId: BigInt(destinationChainId),
    destinationName: AXELAR_CHAIN_NAMES[Number(destinationChainId)]!,
    destinationIsStellar: isStellarChain(destinationChainId),
    recipientOracle: addressToBytes32(recipientOracle)
  };
}

/** The oracles forward the native recipient string to the gateway unchanged. */
function recipient(route: AxelarSubmitRoute) {
  if (route.destinationIsStellar) return bytes32ToStellarContract(route.recipientOracle);
  if (BigInt(route.recipientOracle) >> 160n !== 0n)
    throw new Error("EVM recipient oracle must be a left-padded 20-byte address");
  return bytes32ToAddress(route.recipientOracle);
}

/** EVM AxelarOracle `submit` calldata: paid Relayed mode, zero destination config. */
export function evmAxelarSubmitData(
  route: AxelarSubmitRoute,
  source: `0x${string}`,
  payloads: `0x${string}`[]
) {
  return encodeFunctionData({
    abi: AXELAR_ORACLE_ABI,
    functionName: "submit",
    args: [route.destinationName, recipient(route), source, payloads, BYTES32_ZERO, 0]
  });
}

const scBytes = (hex: `0x${string}`) => nativeToScVal(hexToBytes(hex));

/** Stellar AxelarOracle `submit` arguments: paid Relayed mode, zero destination config. */
export function stellarAxelarSubmitArgs(
  route: AxelarSubmitRoute,
  opts: { source: string; payer: string; payloads: `0x${string}`[]; gasAmount: bigint }
): xdr.ScVal[] {
  return [
    nativeToScVal(route.destinationName, { type: "string" }),
    nativeToScVal(recipient(route), { type: "string" }),
    new Address(opts.source).toScVal(),
    xdr.ScVal.scvVec(opts.payloads.map(scBytes)),
    new Address(opts.payer).toScVal(),
    nativeToScVal(opts.gasAmount, { type: "i128" }),
    scBytes(BYTES32_ZERO),
    xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Relayed")])
  ];
}
