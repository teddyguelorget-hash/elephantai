// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
import * as B from "./banc.mjs"; import fs from "node:fs"; import os from "node:os";
const tmp = fs.mkdtempSync(os.tmpdir() + "/eai3-"); const pc = await B.serveurPC(tmp);
const br = await B.lancerChrome(B.RACINE + "/extension/paquet-chromium-mv3");
const pg = await br.newPage(); const err = []; B.erreursPage(pg, err);
await pg.goto(pc.url, { waitUntil: "networkidle0" }); await B.wait(1500);
console.log(await pg.evaluate(() => ({ mode: Pont.mode, info: Pont.info })), err);
await br.close(); pc.arreter();
