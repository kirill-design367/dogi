import { api, readStorage, save } from "./ui";

// Keep the inbound UTM for the whole visit, including internal navigation.
let visit;
const expired = (v) => !v?.id || Date.now() - v.time > 1800000;
export function startVisit(utm, fallback) {
  visit = readStorage("sessionStorage", "dogi.visit", null);
  const tagged = !!utm.utm_source;
  if (!tagged) utm.utm_source = fallback;
  const key = JSON.stringify(utm);
  if (expired(visit) || (tagged && visit.key !== key)) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    visit = { id, key, time: Date.now() };
    save("sessionStorage", "dogi.utm", utm);
  }
  return trackStep("visit");
}
export function trackStep(step) {
  if (expired(visit))
    startVisit(readStorage("sessionStorage", "dogi.utm", {}), "direct");
  const { utm_source, utm_medium, utm_campaign } = readStorage(
    "sessionStorage",
    "dogi.utm",
    {},
  );
  visit.time = Date.now();
  if (!visit[step]) {
    const current = visit;
    current[step] = true;
    api("visit", {
      body: { visit: current.id, step, utm_source, utm_medium, utm_campaign },
    }).catch(() => {
      delete current[step];
      if (current === visit) save("sessionStorage", "dogi.visit", current);
    });
  }
  save("sessionStorage", "dogi.visit", visit);
  return visit.id;
}
