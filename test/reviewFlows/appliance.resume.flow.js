import { applianceReviewDefaults as review } from '../testData/appliance.review.defaults.js'
import * as data from '../testData/appliance.review.validation.js'
import { VERSION_NAME } from '../testData/appliance.resume.data.js'
import {
  openEvidenceReview,
  verifyTaskStatus
} from './appliance.review.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import Applications from '../page-objects/hetasAdmin/hetas.admin.applianceApplications.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import ErrorSummary from '../page-objects/hetasAdmin/errorSummary.component.js'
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
  testReports: (applianceName) =>
    verifySavedTestResults(applianceName, review.testResults),
  instructionManual: (applianceName) =>
    verifySavedManual(applianceName, {
      title: review.instructionManual.title,
      date: review.instructionManual.publicationDate
    }),
  instructionManualWithVersion: (applianceName) =>
    verifySavedManual(applianceName, {
      title: review.instructionManual.title,
      date: review.instructionManual.publicationDate,
      version: VERSION_NAME
    }),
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
 * @param {string[]} keys any of testReports, instructionManual, instructionManualWithVersion,
 *   permittedFuels, additionalConditions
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

/** Passes the instruction manual with a version name instead of declining a version. */
export async function passInstructionManualWithVersion(applianceName) {
  await openEvidenceReview(applianceName, 'instructionManual')
  await InstructionManual.enterManualTitle(review.instructionManual.title)
  await InstructionManual.enterVersion(VERSION_NAME)
  await InstructionManual.enterPublicationDate(
    review.instructionManual.publicationDate
  )
  await InstructionManual.markAsPassed()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus('Review instruction manual', 'Passed')
}

/** The saved test results are what was entered; leaves via Cancel. */
export async function verifySavedTestResults(applianceName, expected) {
  await openEvidenceReview(applianceName, 'testReports')
  expect(await TestReports.getTestResults()).toEqual(expected)
  await TestReports.cancel()
}

/** The saved manual is what was entered, including the version when one was given; leaves via Cancel. */
export async function verifySavedManual(
  applianceName,
  { title, date, version }
) {
  await openEvidenceReview(applianceName, 'instructionManual')
  expect(await InstructionManual.getManualTitle()).toBe(title)
  expect(await InstructionManual.getPublicationDate()).toEqual(date)
  if (version) {
    expect(await InstructionManual.isVersionYesSelected()).toBe(true)
    expect(await InstructionManual.getVersion()).toBe(version)
  }
  await InstructionManual.cancel()
}

/** Another appliance's test results must not appear on this appliance's untouched form. */
export async function verifyTestResultsNotEntered(applianceName) {
  await openEvidenceReview(applianceName, 'testReports')
  expect(await TestReports.getTestResults()).not.toEqual(review.testResults)
  await TestReports.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)
}

/** Replaces saved test results and passes the review again. */
export async function editSavedTestResults(applianceName, values) {
  await openEvidenceReview(applianceName, 'testReports')
  await TestReports.enterTestResults(values)
  await TestReports.markAsPassed()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus('Review test reports', 'Passed')
}

/** Replaces the saved manual title and passes the review again, keeping the other saved answers. */
export async function editSavedManualTitle(applianceName, title) {
  await openEvidenceReview(applianceName, 'instructionManual')
  await InstructionManual.enterManualTitle(title)
  await InstructionManual.markAsPassed()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus('Review instruction manual', 'Passed')
}

// Leaves a form that is showing errors; Cancel keeps what was saved
async function cancelAndReturn(page, applianceName) {
  await page.cancel()
  await ApplianceReview.verifyPageLoaded(applianceName)
}

/**
 * Forms that were saved and resumed still reject invalid input, and the rejected input does not
 * replace what was saved. Starts and ends on the appliance review page.
 */
export async function verifyResumedFormsStillValidate(applianceName) {
  const labels = data.testReportFields.map(({ label }) => label)

  await openEvidenceReview(applianceName, 'testReports')
  await TestReports.enterTestResults(data.allTestReportFields(''))
  await TestReports.markAsPassed()
  await ErrorSummary.verifyMessages(
    labels.map((label) => data.testReportMessages.required(label))
  )
  await cancelAndReturn(TestReports, applianceName)

  for (const [, value] of data.nonNumericValues) {
    await openEvidenceReview(applianceName, 'testReports')
    await TestReports.enterTestResults(data.allTestReportFields(value))
    await TestReports.markAsPassed()
    await ErrorSummary.verifyMessages(
      labels.map((label) => data.testReportMessages.notANumber(label))
    )
    await cancelAndReturn(TestReports, applianceName)
  }

  await openEvidenceReview(applianceName, 'instructionManual')
  await InstructionManual.enterManualTitle(
    data.characters(data.MANUAL_TITLE_LIMIT + 1)
  )
  await InstructionManual.markAsPassed()
  expect(await ErrorSummary.getMessages()).toContain(
    data.manualMessages.titleLength
  )
  await cancelAndReturn(InstructionManual, applianceName)

  await ApplianceReview.openTask('Enter additional conditions')
  await AdditionalConditions.verifyPageLoaded(applianceName)
  await AdditionalConditions.enterAdditionalConditions('')
  await AdditionalConditions.saveAndMarkAsCompleted()
  expect(await ErrorSummary.getMessages()).toContain(
    data.additionalConditionMessages.required
  )
  await cancelAndReturn(AdditionalConditions, applianceName)

  await ApplianceReview.openTask('Enter additional conditions')
  await AdditionalConditions.enterAdditionalConditions(
    data.characters(data.LONG_TEXT_LIMIT + 1)
  )
  await AdditionalConditions.saveAndMarkAsCompleted()
  expect(await ErrorSummary.getMessages()).toContain(
    data.additionalConditionMessages.tooLong
  )
  await cancelAndReturn(AdditionalConditions, applianceName)
}
