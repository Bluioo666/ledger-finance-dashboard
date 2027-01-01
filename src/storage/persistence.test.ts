import { describe, expect, it } from 'vitest'
import { validateBackupPayload } from './persistence'
import { createSampleState } from '../data/sampleData'

describe('JSON backup validation', () => {
  it('accepts a valid FinanceState backup', () => {
    const sample = createSampleState('2027-01-15')
    const result = validateBackupPayload(sample)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.summary.goalCount).toBe(3)
      expect(result.summary.recurringCount).toBe(5)
      expect(result.summary.startingBalanceCents).toBe(620000)
    }
  })

  it('rejects unsupported schema versions', () => {
    const sample = { ...createSampleState('2027-01-15'), schemaVersion: 99 }
    const result = validateBackupPayload(sample)
    expect(result.ok).toBe(false)
  })

  it('rejects non-integer currency amounts', () => {
    const sample = { ...createSampleState('2027-01-15'), startingBalanceCents: 12.34 }
    const result = validateBackupPayload(sample)
    expect(result.ok).toBe(false)
  })

  it('rejects transactions referencing missing envelopes', () => {
    const sample = createSampleState('2027-01-15')
    sample.transactions.push({
      id: 'bad-tx',
      date: '2027-01-05',
      payee: 'Ghost',
      type: 'expense',
      envelopeId: 'non-existent',
      amountCents: 1000,
    })
    const result = validateBackupPayload(sample)
    expect(result.ok).toBe(false)
  })
})
