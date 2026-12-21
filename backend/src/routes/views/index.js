// Every page loader, keyed by the frontend path it serves (see ../views.js).
import account from "./account.js";
import assets from "./assets.js";
import boardroomAdmin from "./boardroom-admin.js";
import boardroom from "./boardroom.js";
import communication from "./communication.js";
import dashboard from "./dashboard.js";
import inventorySettings from "./inventory-settings.js";
import inventory from "./inventory.js";
import organization from "./organization.js";
import people from "./people.js";
import reports from "./reports.js";
import travel from "./travel.js";

const modules = [account, assets, boardroomAdmin, boardroom, communication, dashboard, inventorySettings, inventory, organization, people, reports, travel];

export const VIEWS = {};
for (const views of modules) {
  for (const [path, load] of Object.entries(views)) {
    if (VIEWS[path]) throw new Error(`Duplicate view ${path}`);
    VIEWS[path] = load;
  }
}
