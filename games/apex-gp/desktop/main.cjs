// Apex Grand Prix desktop app: the shared shell (a window around the game's one HTML file; see shell.cjs).
require("./shell.cjs").run({
  title: "Apex Grand Prix",
  // --bench runs the benchmark where the game has one (the same views at every quality level, a table to copy)
  search: (argv) => (argv.includes("--bench") ? { search: "bench" } : {}),
});
