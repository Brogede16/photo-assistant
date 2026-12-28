export function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    alert("Ændringen kunne ikke gemmes. Kontrollér ledig plads og adgang til lokal lagring i browseren.");
    return false;
  }
  return true;
}
