const gramsPerTroyOunce = 31.1034768;

// Bare values in weight_oz are troy ounces. Older forms also accepted grams.
export function bullionOunces(weight: unknown): number | null {
  const match = String(weight ?? '').trim().match(
    /^(\d+(?:\.\d*)?|\.\d+)(?:\s*\/\s*(\d+))?\s*(oz(?:t)?|troy oz|(?:troy )?ounces?|g(?:rams?)?|kg|kilograms?)?$/i
  );
  if (!match) return null;
  const value = Number(match[1]) / Number(match[2] ?? 1);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[3]?.toLowerCase();
  if (unit?.startsWith('k')) return value * 1000 / gramsPerTroyOunce;
  if (unit?.startsWith('g')) return value / gramsPerTroyOunce;
  return value;
}

const ounces = new Intl.NumberFormat('en-US', { maximumFractionDigits: 5 });
export function formatOunces(value: number) {
  return (value > 0 && value < 0.00001 ? '<0.00001' : ounces.format(value)) + ' oz';
}
