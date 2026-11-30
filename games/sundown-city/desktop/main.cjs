// Sundown City desktop app: the shared shell (a window around the game's one HTML file; see shell.cjs).
require("./shell.cjs").run({
  title: "Sundown City",
  id: "sundown-city", // (names the folder of its logs: ~/.local/state/sundown-city/logs on Linux)
  // --bench runs the benchmark where the game has one (the same views at every quality level, a table to copy)
  search: (argv) => (argv.includes("--bench") ? { search: "bench" } : {}),
});
