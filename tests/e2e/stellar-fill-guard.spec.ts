import { expect, test } from "@playwright/test";

test("the fill action rejects an unsupported Axelar corridor before contacting the wallet", async ({
  page
}) => {
  await page.goto("/");
  const fill = page.evaluate(async () => {
    const { Solver } = await import("/src/lib/libraries/solver.ts");
    const { AXELAR_NETWORKS, stellarContractHex } = await import("/src/lib/axelarNetworks.ts");
    const stellar = AXELAR_NETWORKS.mainnet.stellar;
    const word = `0x${"11".repeat(32)}`;
    const order = {
      originChainId: BigInt(stellar.chainId),
      inputOracle: stellarContractHex(stellar.oracle),
      user: word,
      nonce: 1n,
      fillDeadline: 100,
      expires: 200,
      inputs: [[1n, 1n]],
      outputs: [
        {
          chainId: 42161n, // Arbitrum is outside lintent's Stellar ↔ Base corridor.
          amount: 1n,
          oracle: word,
          settler: word,
          recipient: word,
          token: word,
          callbackData: "0x",
          context: "0x"
        }
      ]
    };
    const orderContainer = {
      order,
      inputSettler: stellarContractHex(stellar.inputEscrow),
      sponsorSignature: { type: "None", payload: "0x" },
      allocatorSignature: { type: "None", payload: "0x" }
    };
    const wallet = {
      getChainId: () => {
        throw new Error("Unexpected wallet request");
      }
    };
    return Solver.fill(
      wallet,
      { orderContainer, outputs: order.outputs },
      { account: () => "0x1111111111111111111111111111111111111111" }
    )();
  });
  await expect(fill).rejects.toThrow("Unsupported Axelar corridor");
});
