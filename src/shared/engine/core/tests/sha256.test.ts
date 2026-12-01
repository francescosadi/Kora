import { describe, expect, it } from "vitest";
import { sha256Hex } from "../src/sha256";

describe("sha256", () => {
  // Vecteurs officiels du NIST (FIPS 180-2, annexe B).
  it("donne les empreintes officielles", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  // Longueurs autour des frontières de bloc, là où le remplissage se trompe
  // le plus souvent. Valeurs de référence calculées avec le SHA-256 de Node.
  it("gère les messages qui débordent sur un bloc supplémentaire", () => {
    expect(sha256Hex("a".repeat(55))).toBe(
      "9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318",
    );
    expect(sha256Hex("a".repeat(56))).toBe(
      "b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a",
    );
    expect(sha256Hex("a".repeat(64))).toBe(
      "ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb",
    );
    expect(sha256Hex("a".repeat(119))).toBe(
      "31eba51c313a5c08226adf18d4a359cfdfd8d2e816b13f4af952f7ea6584dcfb",
    );
  });

  it("refuse les caractères hors ASCII imprimable", () => {
    expect(() => sha256Hex("carré")).toThrow();
    expect(() => sha256Hex("a\nb")).toThrow();
  });
});
