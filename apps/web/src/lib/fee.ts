/**
 * Mirrors compute_fee_amount() in SQL so the deal form can preview the
 * number before the row exists. The database stays the authority — this
 * is only what the user sees while typing.
 */
export function previewFee(input: {
  deal_type: 'sale' | 'rent'
  fee_type: 'flat' | 'percent'
  fee_value: number
  deal_value?: number | null
  agreed_rent?: number | null
}) {
  const base = input.deal_type === 'rent' ? (input.agreed_rent ?? 0) : (input.deal_value ?? 0)
  const amount = input.fee_type === 'flat' ? input.fee_value : (base * input.fee_value) / 100
  return Math.round(amount * 100) / 100
}
