import { listingTask } from './appliance.review.flow.js'
import { openApplianceDetails } from './appliance.amend.flow.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import ApplianceDetails from '../page-objects/hetasAdmin/hetas.admin.checkApplianceDetails.page.js'
import PermittedFuel from '../page-objects/hetasAdmin/hetas.admin.permittedFuel.page.js'
import AdditionalConditions from '../page-objects/hetasAdmin/hetas.admin.additionalConditions.page.js'
import ErrorSummary from '../page-objects/hetasAdmin/errorSummary.component.js'

/**
 * Cancel steps for the public listing tasks. Each starts and ends on the review page of the
 * appliance, and reads of saved values leave their task via Cancel so nothing is changed.
 */

async function openPermittedFuels(applianceName) {
  await ApplianceReview.openTask(listingTask('permittedFuels'))

  await PermittedFuel.verifyPageLoaded(applianceName)
}

async function openAdditionalConditions(applianceName) {
  await ApplianceReview.openTask(listingTask('additionalConditions'))

  await AdditionalConditions.verifyPageLoaded(applianceName)
}

/** The saved fuels and burns wood answer (null while unanswered). */
export async function readPermittedFuels(applianceName) {
  await openPermittedFuels(applianceName)
  const saved = {
    fuels: await PermittedFuel.getPermittedFuels(),
    burnsWood: await PermittedFuel.getBurnsWoodAnswer()
  }
  await PermittedFuel.cancel()

  await ApplianceReview.verifyPageLoaded(applianceName)
  return saved
}

export async function readAdditionalConditions(applianceName) {
  await openAdditionalConditions(applianceName)
  const saved = await AdditionalConditions.getAdditionalConditions()
  await AdditionalConditions.cancel()

  await ApplianceReview.verifyPageLoaded(applianceName)
  return saved
}

/**
 * Edits Check permitted fuels and leaves via Cancel. When `rejectedWith` is given the form is
 * submitted first and must refuse it with that message.
 *
 * @param {{fuels?: string, changeWoodAnswer?: boolean}} edit changeWoodAnswer picks the answer
 *   opposite to the current one (Yes while unanswered)
 */
export async function cancelPermittedFuelsEdit(
  applianceName,
  { fuels, changeWoodAnswer = false },
  rejectedWith
) {
  await openPermittedFuels(applianceName)
  if (fuels !== undefined) {
    await PermittedFuel.enterPermittedFuels(fuels)
  }
  if (changeWoodAnswer) {
    if ((await PermittedFuel.getBurnsWoodAnswer()) === 'Yes') {
      await PermittedFuel.markBurnsWoodNo()
    } else {
      await PermittedFuel.markBurnsWoodYes()
    }
  }
  if (rejectedWith) {
    await PermittedFuel.markAsCompleted()
    await expect(ErrorSummary.summary).toBeDisplayed()
    expect(await ErrorSummary.getMessages()).toContain(rejectedWith)
  }
  await PermittedFuel.cancel()

  await ApplianceReview.verifyPageLoaded(applianceName)
}

/** Edits Enter additional conditions and leaves via Cancel; see cancelPermittedFuelsEdit. */
export async function cancelAdditionalConditionsEdit(
  applianceName,
  text,
  rejectedWith
) {
  await openAdditionalConditions(applianceName)
  await AdditionalConditions.enterAdditionalConditions(text)
  if (rejectedWith) {
    await AdditionalConditions.saveAndMarkAsCompleted()
    await expect(ErrorSummary.summary).toBeDisplayed()
    expect(await ErrorSummary.getMessages()).toContain(rejectedWith)
  }
  await AdditionalConditions.cancel()

  await ApplianceReview.verifyPageLoaded(applianceName)
}

/** Cancel on Check appliance details itself returns to the review without completing the task. */
export async function cancelApplianceDetailsTask(applianceName) {
  await openApplianceDetails(applianceName)
  await ApplianceDetails.cancel()

  await ApplianceReview.verifyPageLoaded(applianceName)
}
