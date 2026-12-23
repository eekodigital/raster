/**
 * fast-check settings for property tests (#219). The pull request tier runs
 * 100 cases with a fixed seed, so a pull request is never failed by luck.
 * `FC_RUNS` and `FC_SEED` override them, e.g. for the full tier:
 * `FC_RUNS=2000 FC_SEED=random vp test run`. A failure prints its seed and
 * the smallest failing case: add that case to the fixtures.
 */
import type { Parameters } from "fast-check";

const seed = process.env.FC_SEED;

export const RUNS: Parameters<unknown> = {
  numRuns: Number(process.env.FC_RUNS) || 100,
  seed: seed === "random" ? undefined : Number(seed ?? 219),
};
