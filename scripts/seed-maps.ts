import { init, id } from "@instantdb/admin";
import schema from "../src/instant.schema";

const adminDb = init({
  appId: process.env.NEXT_PUBLIC_INSTANT_APP_ID!,
  adminToken: process.env.INSTANT_APP_ADMIN_TOKEN!,
  schema,
});

const maps = [
  { id: id(), name: "de_dustbowl" },
  { id: id(), name: "cs_assault" },
  { id: id(), name: "de_nuke" },
  { id: id(), name: "cs_militia" },
  { id: id(), name: "de_inferno" },
];

async function seed() {
  console.log("Seeding maps...");

  const txs = maps.map((map) =>
    adminDb.tx.maps[map.id].update({ name: map.name })
  );

  await adminDb.transact(txs);

  console.log("Maps seeded successfully!");
  console.log(
    "Created maps:",
    maps.map((m) => m.name).join(", ")
  );
}

seed().catch(console.error);
