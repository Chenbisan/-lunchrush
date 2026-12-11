import "./style.css";
import { restaurants } from "../game/restaurants/index.ts";
import type { Restaurant } from "../game/types.ts";
import { renderResults, renderTitle } from "./ui/screens.ts";
import { runShift } from "./ui/shift.ts";

const app = document.getElementById("app")!;
let stop: (() => void) | undefined;

function home() {
  stop?.();
  renderTitle(app, restaurants, play);
}

function play(r: Restaurant) {
  stop?.();
  stop = runShift(app, r, (s) => {
    stop?.();
    stop = undefined;
    renderResults(app, s, () => play(r), home);
  });
}

home();
