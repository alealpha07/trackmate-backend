import { applyTranslations } from "/web/lib/common.js";
import { backWithHistory } from "/web/lib/shell.js";

applyTranslations();
backWithHistory(document.getElementById("back"));
