/** Entry point: builds the catalog, loads the saved state and shows the first screen. The 3D stage follows later. */
import "./ui/theme.css";
import "./ui/styles.css";
import { subjects, extras } from "./content/index.js";
import { buildCatalog } from "./core/catalog.js";
import { app, boot, go, register, watchBack, watchOtherTabs } from "./ui/app.js";
import { watchKeys } from "./ui/play.js";
import { chest, trophy } from "./ui/screens/chest.js";
import { map } from "./ui/screens/map.js";
import { play } from "./ui/screens/play-view.js";
import { profiles } from "./ui/screens/profiles.js";
import { report } from "./ui/screens/report.js";
import { run, surf } from "./ui/screens/surf.js";
import { welcome } from "./ui/screens/welcome.js";
import { worlds } from "./ui/screens/worlds.js";
import { loadStage } from "./ui/stage-view.js";

for (const [name, render] of Object.entries({ welcome, map, worlds, profiles, play, chest, trophy, surf, run, report })) register(name, render);

boot(buildCatalog(subjects, extras));
watchKeys();
watchBack();
watchOtherTabs(() => go(app.p ? "map" : "welcome"));
go(app.p ? "map" : "welcome");

// The interface must respond first; the engine is large.
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
idle(() => loadStage(), { timeout: 1500 });

// Read access for the browser test.
if (new URLSearchParams(location.search).has("test")) window.__kroko = app;
