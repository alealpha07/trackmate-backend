import { applyTranslations } from "./common.js";
import { backWithHistory } from "./shell.js";

applyTranslations();
backWithHistory(document.getElementById("back"));
