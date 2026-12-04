/**
 * Labels, validation cases and boundary values for amending manufacturer appliance data on the
 * Check appliance details child screens. Messages and limits were confirmed against the live admin.
 */

export const characters = (count, char = 'a') => char.repeat(count)

export const FIELD_LABELS = {
  modelName: 'Model name',
  modelNumber: 'Model number (optional)',
  applianceType: 'Appliance type',
  variant: 'Is it a variant of a certified appliance?',
  variantDetails: 'Variant details',
  nominalOutput: 'Nominal (thermal) output',
  multifuel: 'Is it a multifuel appliance?'
}

export const messages = {
  modelName: 'Enter the model name',
  modelNumber: 'Enter the model number',
  nominalOutputRequired: 'Enter the nominal (thermal) output of the appliance',
  nominalOutputTooHigh: 'Nominal (thermal) output must be less than 1,000 kW',
  multifuel: 'Select yes if the appliance is a multifuel appliance',
  variantDetailsRequired: 'Enter details of the certified variant appliance',
  variantDetailsTooLong: /^Details must be 1000 characters or less/,
  variantDetailsTooLongExact:
    'Details must be 1000 characters or less (1 character too many)'
}

export const VARIANT_DETAILS_LIMIT = 1000

// Invalid input: each is rejected with its message and leaves the saved value unchanged
export const validationCases = [
  {
    field: 'modelName',
    description: 'an empty model name',
    value: '',
    message: messages.modelName
  },
  {
    field: 'modelName',
    description: 'a model name of spaces only',
    value: '   ',
    message: messages.modelName
  },
  {
    field: 'nominalOutput',
    description: 'an empty nominal output',
    value: '',
    message: messages.nominalOutputRequired
  },
  {
    field: 'nominalOutput',
    description: 'a nominal output of letters',
    value: 'abc',
    message: messages.nominalOutputRequired
  },
  {
    field: 'nominalOutput',
    description: 'a nominal output of exactly 1,000',
    value: '1000',
    message: messages.nominalOutputTooHigh
  },
  {
    field: 'nominalOutput',
    description: 'a nominal output in exponent notation reaching 1,000',
    value: '1e3',
    message: messages.nominalOutputTooHigh
  },
  {
    field: 'nominalOutput',
    description: 'a very large nominal output',
    value: '9999999',
    message: messages.nominalOutputTooHigh
  },
  {
    field: 'multifuel',
    description: 'no multifuel answer',
    value: null,
    message: messages.multifuel
  },
  {
    field: 'variant',
    description: 'a variant answer of Yes without details',
    value: { isVariant: true, details: '' },
    message: messages.variantDetailsRequired
  },
  {
    field: 'variant',
    description: `variant details of ${VARIANT_DETAILS_LIMIT + 1} characters`,
    value: { isVariant: true, details: characters(VARIANT_DETAILS_LIMIT + 1) },
    message: messages.variantDetailsTooLong
  }
]

// Valid edge input: each is saved and shown on the summary
export const boundaryCases = {
  modelName: [
    ['one character', 'Z'],
    ['special characters and markup', 'Model & <b>x</b> é-ü/#1'],
    ['255 characters', characters(255, 'm')]
  ],
  modelNumber: [
    ['special characters', 'A/B-1_#2'],
    ['100 characters', characters(100, '9')]
  ],
  nominalOutput: [
    ['the smallest decimal', '0.1'],
    ['a whole number', '1'],
    ['just under the limit', '999'],
    ['a long decimal just under the limit', '999.999'],
    ['surrounding spaces', ' 4 ']
  ],
  applianceType: ['Stove', 'Boiler', 'Inset appliance', 'Cooker', 'Pizza oven'],
  variantDetails: [
    [
      `${VARIANT_DETAILS_LIMIT} characters`,
      characters(VARIANT_DETAILS_LIMIT, 'v')
    ]
  ]
}
