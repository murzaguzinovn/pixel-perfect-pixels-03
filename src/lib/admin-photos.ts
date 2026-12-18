export function requestPhotos(id: string, paths: readonly unknown[]) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id)) return [];
  const slots = new Set<string>();
  return paths.filter((path): path is string => {
    if (typeof path !== "string" || !path.startsWith(id + "/")) return false;
    const file = path.slice(id.length + 1);
    if (!/^[1-5]\.(?:jpe?g|png|webp)$/.test(file) || slots.has(file.charAt(0))) return false;
    slots.add(file.charAt(0));
    return true;
  });
}
