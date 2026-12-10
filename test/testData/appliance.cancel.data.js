import {
  boundaryCases,
  characters,
  validationCases
} from './appliance.amend.data.js'
import {
  LONG_TEXT_LIMIT,
  additionalConditionMessages,
  permittedFuelMessages
} from './appliance.review.validation.js'

/**
 * Input entered and then cancelled on the Check appliance details Change screens and on the
 * Check permitted fuels and Enter additional conditions tasks. Cancel never validates, so invalid
 * input is included: it must be discarded without an error and without being saved.
 */

export const DISCARDED_VARIANT_DETAILS = 'Cancelled variant details'

/**
 * One value per Change screen, each different from what the appliance was submitted with, for
 * entering on every screen and cancelling in one visit.
 */
export const discardedValues = (appliance, runId) => ({
  modelName: `Cancelled model ${runId}`,
  modelNumber: `CANCEL-${runId}`,
  applianceType: 'Pizza oven',
  variant:
    appliance.variantOfCertifiedAppliance === 'Yes'
      ? { isVariant: false, details: '' }
      : { isVariant: true, details: DISCARDED_VARIANT_DETAILS },
  nominalOutput: '77',
  multifuel: appliance.multifuel === 'Yes' ? 'No' : 'Yes'
})

const boundaryCancelCases = (field, noun, cases) =>
  cases.map(([description, value]) => ({
    field,
    description: `${noun} of ${description}`,
    value
  }))

// Valid input: it would be saved if the screen were submitted
const validCancelCases = [
  {
    field: 'modelName',
    description: 'a different model name',
    value: 'Cancelled model name'
  },
  ...boundaryCancelCases('modelName', 'a model name', boundaryCases.modelName),
  {
    field: 'modelNumber',
    description: 'a different model number',
    value: 'CANCEL-1'
  },
  ...boundaryCancelCases(
    'modelNumber',
    'a model number',
    boundaryCases.modelNumber
  ),
  ...boundaryCases.applianceType.map((type) => ({
    field: 'applianceType',
    description: `the appliance type ${type}`,
    value: type
  })),
  {
    field: 'variant',
    description: 'a variant answer of No',
    value: { isVariant: false, details: '' }
  },
  {
    field: 'variant',
    description: 'a variant answer of Yes with details',
    value: { isVariant: true, details: DISCARDED_VARIANT_DETAILS }
  },
  ...boundaryCancelCases(
    'variant',
    'variant details',
    boundaryCases.variantDetails.map(([description, details]) => [
      description,
      { isVariant: true, details }
    ])
  ),
  ...boundaryCancelCases(
    'nominalOutput',
    'a nominal output',
    boundaryCases.nominalOutput
  ),
  {
    field: 'multifuel',
    description: 'a multifuel answer of Yes',
    value: 'Yes'
  },
  { field: 'multifuel', description: 'a multifuel answer of No', value: 'No' }
]

// Invalid input: a no-op entry for multifuel (no answer) is left out as it changes nothing
const invalidCancelCases = validationCases
  .filter(({ value }) => value !== null)
  .map(({ field, description, value }) => ({
    field,
    description: `${description} (invalid)`,
    value
  }))

export const changeScreenCancelCases = [
  ...validCancelCases,
  ...invalidCancelCases
]

// Free text for the two listing tasks; `rejectedWith` cases are submitted first and refused
const listingTextCancelCases = (messages) => [
  { description: 'different text', text: 'Cancelled entry' },
  {
    description: 'text across several lines',
    text: 'First line\nSecond line\n\nFourth line'
  },
  {
    description: 'text with markup and special characters',
    text: '<script>alert(1)</script> & "quotes" é-ü/#1'
  },
  {
    description: `text of ${LONG_TEXT_LIMIT} characters`,
    text: characters(LONG_TEXT_LIMIT)
  },
  { description: 'empty text', text: '' },
  { description: 'text of spaces only', text: '   ' },
  {
    description: `text of ${LONG_TEXT_LIMIT + 1} characters`,
    text: characters(LONG_TEXT_LIMIT + 1)
  },
  {
    description: 'empty text that is submitted and rejected',
    text: '',
    rejectedWith: messages.required
  },
  {
    description: `text of ${LONG_TEXT_LIMIT + 1} characters that is submitted and rejected`,
    text: characters(LONG_TEXT_LIMIT + 1),
    rejectedWith: messages.tooLong
  }
]

export const permittedFuelsCancelCases = [
  ...listingTextCancelCases(permittedFuelMessages).map(
    ({ description, text, rejectedWith }) => ({
      description: `a fuel list of ${description}`,
      edit: { fuels: text },
      rejectedWith
    })
  ),
  {
    description: 'the opposite burns wood answer',
    edit: { changeWoodAnswer: true }
  },
  {
    description: 'a different fuel list and the opposite burns wood answer',
    edit: { fuels: 'Cancelled entry', changeWoodAnswer: true }
  }
]

export const additionalConditionsCancelCases = listingTextCancelCases(
  additionalConditionMessages
).map(({ description, ...rest }) => ({
  description: `additional conditions of ${description}`,
  ...rest
}))
