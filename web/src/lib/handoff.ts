/** Menyerahkan file hasil ke alat berikutnya tanpa unduh dan unggah ulang. */
let pending: File[] = []

export function handOff(files: File[]) {
  pending = files
}

export function takeHandoff(): File[] {
  const f = pending
  pending = []
  return f
}
