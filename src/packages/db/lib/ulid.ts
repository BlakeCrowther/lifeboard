const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** A ULID: 10 characters of time (ms, sorts by creation) then 16 random ones. */
export function newUlid(
  now: number = Date.now(),
  random: () => number = Math.random,
): string {
  let time = "";
  for (let left = now, i = 0; i < 10; i++, left = Math.floor(left / 32))
    time = (CROCKFORD[left % 32] ?? "0") + time;
  let tail = "";
  for (let i = 0; i < 16; i++)
    tail += CROCKFORD[Math.floor(random() * 32) % 32] ?? "0";
  return time + tail;
}
