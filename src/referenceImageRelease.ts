// Keep source assets in the project for review, but omit them from public
// builds until the Mint's currency-design terms have been reviewed for this use.
export const releaseReferenceHolds = [
  '/specimens/series/presidential-dollar.png',
  '/specimens/series/washington-50-state-quarters.png',
] as const;

export function releaseReferenceAllowed(src:string){
  return src.startsWith('/specimens/series/') && !releaseReferenceHolds.some(held=>held===src);
}
