import { StrKey } from "@stellar/stellar-sdk";
import { STELLAR_MAINNET_CHAIN_ID } from "@lifi/intent";
import { bytesToHex } from "viem";
import { base, baseSepolia } from "viem/chains";

export const STELLAR_TESTNET_ID = 1201081091099711;

export type AxelarEvmDeployment = {
  axelarName: string;
  oracle: `0x${string}`;
  usdc: `0x${string}`;
};
export type AxelarNetwork = {
  mainnet: boolean;
  estimatorUrl: string;
  /** Stellar contracts are C-strkeys. */
  stellar: {
    chainId: number;
    axelarName: string;
    oracle: string;
    inputEscrow: string;
    outputSettler: string;
    usdc: string;
  };
  /** Supported EVM counterparts of the Stellar chain, keyed by chain id. */
  evm: Partial<Record<number, AxelarEvmDeployment>>;
};

// Public deployment records, matching order-service `/api/v1/contracts` per network.
// Stellar: intent-soroban `4dccf82`, deployed 2026-11-30. EVM: lifi-oif `c8454cb`.
// A corridor is listed only when the Stellar oracle maps the EVM chain's Axelar name.
export const AXELAR_NETWORKS: { mainnet: AxelarNetwork; testnet: AxelarNetwork } = {
  mainnet: {
    mainnet: true,
    estimatorUrl: "https://api.axelarscan.io/gmp/estimateGasFeeForNHops",
    stellar: {
      chainId: Number(STELLAR_MAINNET_CHAIN_ID),
      axelarName: "stellar",
      oracle: "CDSN4CVTTI3CSVCBW4MRHNPNHRMM5IMHEGSGXAQNPMXMAZDFNONAGD7D",
      inputEscrow: "CB4OBW74NZMJIPEOXZJNK4UO3TWRVJWJOOJJF5X2KEY7UY65XRJLEVJZ",
      outputSettler: "CAIBQWLKC3EMOE7VDKQCJFLDDLEAVBTMF2OG5PDYVBSQGMENC6ZH72DX",
      usdc: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"
    },
    evm: {
      [base.id]: {
        axelarName: "base",
        // Lowercase, as on testnet: the Stellar oracle forwards this string to Axelar unchanged.
        oracle: "0x23b8a6d877543b54a911bc1ea056b0df71f760c7",
        usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
      }
    }
  },
  testnet: {
    mainnet: false,
    estimatorUrl: "https://testnet.api.axelarscan.io/gmp/estimateGasFeeForNHops",
    stellar: {
      chainId: STELLAR_TESTNET_ID,
      axelarName: "stellar-2026-q1-2",
      oracle: "CC5EB2MBCSMH3ALGDQYOGBB2DMCAGXYAOZRPFGIRT44APGQRAEBEVGBH",
      inputEscrow: "CBA4VPFFOASNKUN4EXC2YLSIWCWUATLDVGVCSZP4ZLDTANGFE6KWXYV5",
      outputSettler: "CBH65VCEEAXLR2APAIMZVTWMGCHQ6N2ZIASI7NYQO4MIOPY4BWJR3TV5",
      usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
    },
    evm: {
      [baseSepolia.id]: {
        axelarName: "base-sepolia",
        oracle: "0x7bec62dd796b39ac36bbdc8a8470a77cae5c8716",
        usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e"
      }
    }
  }
};
const networks = [AXELAR_NETWORKS.mainnet, AXELAR_NETWORKS.testnet];

export function stellarContractHex(address: string) {
  return bytesToHex(StrKey.decodeContract(address));
}

export type AxelarCorridor = {
  network: AxelarNetwork;
  evmChainId: number;
  evm: AxelarEvmDeployment;
};
/** The supported Stellar ↔ EVM corridor between `a` and `b`, in either direction. */
export function findAxelarCorridor(
  a: number | bigint,
  b: number | bigint
): AxelarCorridor | undefined {
  for (const network of networks) {
    const stellar = network.stellar.chainId;
    const evmChainId =
      Number(a) === stellar ? Number(b) : Number(b) === stellar ? Number(a) : undefined;
    const evm = evmChainId === undefined ? undefined : network.evm[evmChainId];
    if (evm) return { network, evmChainId: evmChainId!, evm };
  }
  return undefined;
}
export function axelarCorridor(a: number | bigint, b: number | bigint): AxelarCorridor {
  const corridor = findAxelarCorridor(a, b);
  if (!corridor) throw new Error(`Unsupported Axelar corridor: ${a} ↔ ${b}`);
  return corridor;
}
/** Raw Stellar settler ids for the SDK's `getStellarDeployment` hook. */
export function stellarSettlers(chainId: bigint) {
  const network = networks.find(({ stellar }) => BigInt(stellar.chainId) === chainId);
  if (!network) return undefined;
  return {
    inputEscrow: stellarContractHex(network.stellar.inputEscrow),
    outputSettler: stellarContractHex(network.stellar.outputSettler)
  };
}
