import { FIELD_LABELS } from '../testData/appliance.amend.data.js'
import { listingTask } from './appliance.review.flow.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import ApplianceDetails from '../page-objects/hetasAdmin/hetas.admin.checkApplianceDetails.page.js'
import Change from '../page-objects/hetasAdmin/hetas.admin.changeApplianceDetail.page.js'
import ErrorSummary from '../page-objects/hetasAdmin/errorSummary.component.js'

/**
 * Amend steps for the manufacturer data shown on "Check appliance details". Each field has its own
 * Change screen; every helper starts and ends on the Check appliance details page.
 */

// How each field is changed on its screen, and what the summary shows once it is saved
const FIELDS = {
  modelName: {
    label: FIELD_LABELS.modelName,
    question: 'What is the model name?',
    enter: (value) => Change.enterModelName(value),
    read: () => Change.getModelName(),
    summary: (value) => ({ [FIELD_LABELS.modelName]: value.trim() })
  },
  modelNumber: {
    label: FIELD_LABELS.modelNumber,
    question: 'What is the model number?',
    enter: (value) => Change.enterModelNumber(value),
    read: () => Change.getModelNumber(),
    summary: (value) => ({ [FIELD_LABELS.modelNumber]: value })
  },
  applianceType: {
    label: FIELD_LABELS.applianceType,
    question: 'What type of appliance is',
    enter: (value) => value && Change.selectApplianceType(value),
    read: () => Change.getSelectedApplianceType(),
    summary: (value) => ({ [FIELD_LABELS.applianceType]: value })
  },
  variant: {
    label: FIELD_LABELS.variant,
    question: 'a variant of a certified appliance?',
    enter: (value) => Change.answerVariant(value),
    read: () => Change.getVariantAnswer(),
    summary: ({ isVariant, details }) =>
      isVariant
        ? {
            [FIELD_LABELS.variant]: 'Yes',
            [FIELD_LABELS.variantDetails]: details
          }
        : { [FIELD_LABELS.variant]: 'No' }
  },
  nominalOutput: {
    label: FIELD_LABELS.nominalOutput,
    question: 'What is the nominal (thermal) output of',
    enter: (value) => Change.enterNominalOutput(value),
    read: () => Change.getNominalOutput(),
    summary: (value) => ({ [FIELD_LABELS.nominalOutput]: `${value.trim()} kW` })
  },
  multifuel: {
    label: FIELD_LABELS.multifuel,
    question: 'a multifuel appliance?',
    enter: (value) => value && Change.selectMultifuel(value),
    read: () => Change.getMultifuelAnswer(),
    summary: (value) => ({ [FIELD_LABELS.multifuel]: value })
  }
}

/** Opens Check appliance details for the appliance from its review page. */
export async function openApplianceDetails(applianceName) {
  await ApplianceReview.openTask(listingTask('applianceDetails'))

  await ApplianceDetails.verifyPageLoaded(applianceName)
}

/** Every named summary row has a Change link. */
export async function verifyChangeLinks(labels) {
  for (const label of labels) {
    await ApplianceDetails.verifyChangeLinkOffered(label)
  }
}

export async function verifySummary(expected) {
  for (const [label, value] of Object.entries(expected)) {
    expect(await ApplianceDetails.getApplianceDetail(label)).toBe(value)
  }
}

/** The values currently shown for the named summary rows. */
export async function readSummary(labels) {
  const summary = {}
  for (const label of labels) {
    summary[label] = await ApplianceDetails.getApplianceDetail(label)
  }
  return summary
}

/** Opens the field's Change screen from the summary and checks it is the right one. */
export async function openChangeScreen(fieldKey) {
  await ApplianceDetails.changeApplianceDetail(FIELDS[fieldKey].label)

  await Change.verifyQuestionShown(FIELDS[fieldKey].question)
}

/**
 * Amends one field and saves, checking the summary shows the new value.
 *
 * @returns the appliance's name afterwards, which changes when the model name is amended
 */
export async function amendField(applianceName, fieldKey, value) {
  const field = FIELDS[fieldKey]
  await openChangeScreen(fieldKey)
  await field.enter(value)
  await Change.save()

  const nameAfter = fieldKey === 'modelName' ? value.trim() : applianceName
  await ApplianceDetails.verifyPageLoaded(nameAfter)
  await verifySummary(field.summary(value))
  return nameAfter
}

/** The Change screen opens showing the field's saved value; leaves via Cancel. */
export async function verifyChangeScreenValue(
  applianceName,
  fieldKey,
  expected
) {
  await openChangeScreen(fieldKey)
  expect(await FIELDS[fieldKey].read()).toEqual(expected)
  await Change.cancel()

  await ApplianceDetails.verifyPageLoaded(applianceName)
}

/** What every Change screen shows, by field key; each is left via Cancel. */
export async function readChangeScreens(applianceName) {
  const values = {}
  for (const fieldKey of Object.keys(FIELDS)) {
    await openChangeScreen(fieldKey)
    values[fieldKey] = await FIELDS[fieldKey].read()
    await Change.cancel()

    await ApplianceDetails.verifyPageLoaded(applianceName)
  }
  return values
}

/** Invalid input is rejected with its message and the saved value is unchanged. */
export async function verifyAmendRejected(
  applianceName,
  fieldKey,
  value,
  expectedMessage
) {
  const field = FIELDS[fieldKey]
  const before = await ApplianceDetails.getApplianceDetail(field.label)

  await openChangeScreen(fieldKey)
  await field.enter(value)
  await Change.save()

  await expect(ErrorSummary.summary).toBeDisplayed()
  const messages = await ErrorSummary.getMessages()
  expect(messages).toHaveLength(1)
  if (expectedMessage instanceof RegExp) {
    expect(messages[0]).toMatch(expectedMessage)
  } else {
    expect(messages[0]).toBe(expectedMessage)
  }
  await Change.cancel()

  await ApplianceDetails.verifyPageLoaded(applianceName)
  expect(await ApplianceDetails.getApplianceDetail(field.label)).toBe(before)
}

/** Cancel discards what was entered: the saved value is unchanged. */
export async function verifyAmendCancelled(applianceName, fieldKey, value) {
  const field = FIELDS[fieldKey]
  const before = await ApplianceDetails.getApplianceDetail(field.label)

  await openChangeScreen(fieldKey)
  await field.enter(value)
  await Change.cancel()

  await ApplianceDetails.verifyPageLoaded(applianceName)
  expect(await ApplianceDetails.getApplianceDetail(field.label)).toBe(before)
}
