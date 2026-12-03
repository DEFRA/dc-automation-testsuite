import { applianceReviewDefaults as review } from '../testData/appliance.review.defaults.js'
import {
  openEvidenceReview,
  verifyTaskStatus
} from './appliance.review.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import Applications from '../page-objects/hetasAdmin/hetas.admin.applianceApplications.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import TestReports from '../page-objects/hetasAdmin/hetas.admin.reviewTestReports.page.js'
import InstructionManual from '../page-objects/hetasAdmin/hetas.admin.reviewInstructionManual.page.js'
import PermittedFuel from '../page-objects/hetasAdmin/hetas.admin.permittedFuel.page.js'
import AdditionalConditions from '../page-objects/hetasAdmin/hetas.admin.additionalConditions.page.js'

/**
 * Save-and-resume steps shared by journeys that leave a review part-way and come back to it,
 * at the appliance level and at the application level.
 */

const UNSAVED_TEXT = 'Typed but never saved'

/** "Save and come back later" on an appliance review returns to its application review. */
export async function saveApplianceAndLeave(applicationReference) {
  await ApplianceReview.saveAndComeBackLater()

  await ApplicationReview.verifyPageLoaded(applicationReference)
}

/**
 * "Come back to this later" on the application review: the application is listed under In
 * progress with the reviewer who started it, and no longer under Not started.
 */
export async function comeBackLaterFromApplication({
  applicationReference,
  reviewer
}) {
  await ApplicationReview.comeBackLater()

  await Applications.verifyPageLoaded()
  await Applications.verifyApplicationInProgress(applicationReference)
  await Applications.verifyApplicationNotAwaitingReview(applicationReference)
  expect(await Applications.getReviewer(applicationReference)).toBe(reviewer)
}

/** From the In progress list, "Continue review" opens the application review. */
export async function resumeFromInProgressList(applicationReference) {
  await Applications.continueReview(applicationReference)

  await ApplicationReview.verifyPageLoaded(applicationReference)
}

/** Resumes as a returning reviewer: a new browser session, the dashboard, then the In progress list. */
export async function resumeInFreshSession(applicationReference) {
  await browser.reloadSession()
  await Dashboard.open()
  await Dashboard.verifyPageLoaded()
  await Dashboard.goToInProgressApplianceApplications()

  await Applications.verifyPageLoaded()
  await Applications.verifyApplicationInProgress(applicationReference)
  await resumeFromInProgressList(applicationReference)
}

/** Opens an appliance's review from the application review page. */
export async function reopenAppliance(applianceName) {
  await ApplicationReview.startApplianceReview(applianceName)

  await ApplianceReview.verifyPageLoaded(applianceName)
}

// Each check opens a saved task, compares what it shows with what was entered, and leaves via Cancel
const SAVED_ENTRY_CHECKS = {
  testReports: async (applianceName) => {
    await openEvidenceReview(applianceName, 'testReports')
    expect(await TestReports.getTestResults()).toEqual(review.testResults)
    await TestReports.cancel()
  },
  instructionManual: async (applianceName) => {
    await openEvidenceReview(applianceName, 'instructionManual')
    expect(await InstructionManual.getManualTitle()).toBe(
      review.instructionManual.title
    )
    expect(await InstructionManual.getPublicationDate()).toEqual(
      review.instructionManual.publicationDate
    )
    await InstructionManual.cancel()
  },
  permittedFuels: async (applianceName) => {
    await ApplianceReview.openTask('Check permitted fuels')
    await PermittedFuel.verifyPageLoaded(applianceName)
    expect(await PermittedFuel.isBurnsWoodYesSelected()).toBe(true)
    await PermittedFuel.cancel()
  },
  additionalConditions: async (applianceName) => {
    await ApplianceReview.openTask('Enter additional conditions')
    await AdditionalConditions.verifyPageLoaded(applianceName)
    expect(await AdditionalConditions.getAdditionalConditions()).toBe(
      review.additionalConditions
    )
    await AdditionalConditions.cancel()
  }
}

/**
 * Checks the entries saved for the named tasks come back as they were entered. Starts and ends
 * on the appliance review page.
 *
 * @param {string[]} keys any of testReports, instructionManual, permittedFuels, additionalConditions
 */
export async function verifySavedEntries(applianceName, keys) {
  for (const key of keys) {
    await SAVED_ENTRY_CHECKS[key](applianceName)
    await ApplianceReview.verifyPageLoaded(applianceName)
  }
}

/**
 * Text typed into a task that is then cancelled is not kept: the task stays untouched and its
 * form is empty when reopened. Applies to the instruction manual and additional conditions of an
 * appliance that has not started either. Starts and ends on the appliance review page.
 */
export async function verifyUnsavedEntriesAreDiscarded(applianceName) {
  await openEvidenceReview(applianceName, 'instructionManual')
  await InstructionManual.enterManualTitle(UNSAVED_TEXT)
  await InstructionManual.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus('Review instruction manual', 'Not reviewed')
  await openEvidenceReview(applianceName, 'instructionManual')
  expect(await InstructionManual.getManualTitle()).toBe('')
  await InstructionManual.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)

  await ApplianceReview.openTask('Enter additional conditions')
  await AdditionalConditions.verifyPageLoaded(applianceName)
  await AdditionalConditions.enterAdditionalConditions(UNSAVED_TEXT)
  await AdditionalConditions.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus('Enter additional conditions', 'Not completed')
  await ApplianceReview.openTask('Enter additional conditions')
  expect(await AdditionalConditions.getAdditionalConditions()).toBe('')
  await AdditionalConditions.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)
}
