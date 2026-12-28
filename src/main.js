/** Entry point: builds the catalog, loads the saved state and shows the first screen. The 3D world follows later. */
import "./ui/theme.css";
import "./ui/styles.css";
import "./ui/low.css";
import { subjects, extras } from "./content/index.js";
import { buildCatalog } from "./core/catalog.js";
import { app, boot, go, register, watchExit, watchOtherTabs } from "./ui/app.js";
import { watchKeyboard } from "./ui/keys.js";
import { showTask, watchKeys } from "./ui/play.js";
import { chest, trophy } from "./ui/screens/chest.js";
import { map } from "./ui/screens/map.js";
import { play } from "./ui/screens/play-view.js";
import { profiles } from "./ui/screens/profiles.js";
import { report } from "./ui/screens/report.js";
import { solutionText } from "./core/maths.js";
import { finishExam, finishRound } from "./ui/screens/result.js";
import { run, surf } from "./ui/screens/surf.js";
import { welcome } from "./ui/screens/welcome.js";
import { worlds } from "./ui/screens/worlds.js";
import { gear } from "./ui/screens/gear.js";
import { watchFullscreen } from "./ui/fullscreen.js";
import { boardGap, loadWorld, world } from "./ui/world.js";

for (const [name, render] of Object.entries({
  welcome,
  map,
  worlds,
  profiles,
  play,
  chest,
  trophy,
  surf,
  run,
  gear,
  report,
}))
  register(name, render);

boot(buildCatalog(subjects, extras));
watchKeyboard();
watchKeys();
watchExit();
watchFullscreen();
watchOtherTabs(() => go(app.p ? "map" : "welcome"));
go(app.p ? "map" : "welcome", { opening: true });

// The interface must respond first; the engine is large.
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
idle(() => loadWorld(), { timeout: 800 });
addEventListener("resize", () => world.refresh());

// Read access for the browser test.
if (new URLSearchParams(location.search).has("test")) {
  window.__kroko = Object.assign(app, { showTask, finishRound, finishExam, solutionText, boardGap });
  Object.defineProperty(app, "stage", { get: () => world.stage });
}
