import { BLOCKED_PATH } from '../testData/appliance.decision.messages.js'
import { OUTCOME_SECTIONS } from '../testData/appliance.outcome.messages.js'
import {
  passTestReports,
  reviewAndAcceptAppliance
} from './appliance.review.flow.js'
import { rejectAppliance } from './appliance.application.flow.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import IncompleteApplication from '../page-objects/hetasAdmin/hetas.admin.incompleteApplicationReview.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'

/**
 * Application-level decision steps shared by journeys that decide appliances in stages. Each
 * starts and ends on the application review page unless stated otherwise.
 */

/** Expected application-page statuses: decided appliances show their decision, the rest Not started. */
export function statusMap(appliances, decided, nameOf) {
  return new Map(
    appliances.map((appliance) => [
      nameOf(appliance),
      decided.includes(appliance)
        ? appliance.decision === 'accept'
          ? 'Accepted'
          : 'Rejected'
        : 'Not started'
    ])
  )
}

/** Makes the appliance's final decision: accepted after a full review, or rejected. */
export async function decideAppliance({
  applicationReference,
  appliance,
  applianceName
}) {
  if (appliance.decision === 'accept') {
    await reviewAndAcceptAppliance({
      applicationReference,
      applianceName,
      submitted: appliance
    })
  } else {
    await rejectAppliance({
      applicationReference,
      applianceName,
      reviewFirst: Boolean(appliance.reviewBeforeDeciding)
    })
  }
}

/** Leaves the appliance undecided, passing its test reports first when it is meant to be partly reviewed. */
export async function leaveUndecided({
  applicationReference,
  applianceName,
  reviewFirst = false
}) {
  if (!reviewFirst) {
    return
  }

  await ApplicationReview.startApplianceReview(applianceName)
  await ApplianceReview.verifyPageLoaded(applianceName)
  await passTestReports(applianceName)
  await ApplianceReview.saveAndComeBackLater()
  await ApplicationReview.verifyPageLoaded(applicationReference)
}

export async function verifyNothingToSubmit() {
  await expect(Outcome.submitForApprovalLink).not.toExist()
  await expect(Outcome.finishReviewLink).not.toExist()
}

/** Selects Continue and checks the "Review is not complete" page; ends on that page. */
export async function verifyContinueBlocked() {
  await ApplicationReview.continueToNextStep()

  await IncompleteApplication.verifyPageLoaded()
  await IncompleteApplication.verifyFinalDecisionRequired()
  await expect(browser).toHaveUrl(expect.stringContaining(BLOCKED_PATH))
  await verifyNothingToSubmit()
}

/** Checks the finish-review page lists each appliance in the right section for its decision. */
export async function verifyOutcomeFor(appliances, nameOf) {
  const suitable = appliances
    .filter(({ decision }) => decision === 'accept')
    .map(nameOf)
    .sort()
  const unsuitable = appliances
    .filter(({ decision }) => decision === 'reject')
    .map(nameOf)
    .sort()

  await Outcome.verifyPageLoaded()
  if (unsuitable.length === 0) {
    expect([...(await Outcome.getSuitableAppliances())].sort()).toEqual(
      suitable
    )
    await Outcome.verifyReadyForGovernmentApproval()
    return
  }

  const listed = async (section) =>
    [...(await Outcome.getSectionAppliances(section))].sort()
  expect(await listed(OUTCOME_SECTIONS.suitable)).toEqual(suitable)
  expect(await listed(OUTCOME_SECTIONS.unsuitable)).toEqual(unsuitable)
  await Outcome.verifyUnsuitableAdviceShown()
  await Outcome.verifyReadyForGovernmentApproval()
}
