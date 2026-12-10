import { applianceReviewDefaults as review } from '../testData/appliance.review.defaults.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import TestReports from '../page-objects/hetasAdmin/hetas.admin.reviewTestReports.page.js'
import TechnicalDrawings from '../page-objects/hetasAdmin/hetas.admin.reviewTechnicalDrawings.page.js'
import ConformityMark from '../page-objects/hetasAdmin/hetas.admin.reviewConformityMark.page.js'
import InstructionManual from '../page-objects/hetasAdmin/hetas.admin.reviewInstructionManual.page.js'
import ApplianceDetails from '../page-objects/hetasAdmin/hetas.admin.checkApplianceDetails.page.js'
import PermittedFuel from '../page-objects/hetasAdmin/hetas.admin.permittedFuel.page.js'
import AdditionalConditions from '../page-objects/hetasAdmin/hetas.admin.additionalConditions.page.js'
import IncompleteReview from '../page-objects/hetasAdmin/hetas.admin.incompleteReview.page.js'

/**
 * Review steps shared by every appliance certification journey. Each starts and ends on the
 * review page of the appliance being worked on.
 */

export const ALL_TASKS = [
  'Review test reports',
  'Review technical drawings',
  'Review conformity mark',
  'Review instruction manual',
  'Check appliance details',
  'Check permitted fuels',
  'Enter additional conditions'
]

// Each evidence review is passed or failed from its own page; the keys are stable test vocabulary
const EVIDENCE_REVIEWS = {
  testReports: {
    task: 'Review test reports',
    page: TestReports,
    pass: async () => {
      await TestReports.enterTestResults(review.testResults)
      await TestReports.markAsPassed()
    }
  },
  technicalDrawings: {
    task: 'Review technical drawings',
    page: TechnicalDrawings,
    pass: () => TechnicalDrawings.markAsPassed()
  },
  conformityMark: {
    task: 'Review conformity mark',
    page: ConformityMark,
    pass: () => ConformityMark.markAsPassed()
  },
  instructionManual: {
    task: 'Review instruction manual',
    page: InstructionManual,
    pass: async () => {
      await InstructionManual.enterManualTitle(review.instructionManual.title)
      await InstructionManual.skipVersion()
      await InstructionManual.enterPublicationDate(
        review.instructionManual.publicationDate
      )
      await InstructionManual.markAsPassed()
    }
  }
}

export const EVIDENCE_KEYS = Object.keys(EVIDENCE_REVIEWS)

export const evidenceTask = (key) => EVIDENCE_REVIEWS[key].task

export async function verifyTaskStatus(taskName, expectedStatus) {
  const status = await ApplianceReview.getTaskStatus(taskName)
  expect(status).toBe(expectedStatus)
}

export async function getTaskStatuses() {
  const statuses = {}
  for (const task of ALL_TASKS) {
    statuses[task] = await ApplianceReview.getTaskStatus(task)
  }
  return statuses
}

// A task nobody has touched: reviews read "Not reviewed", listing tasks "Not completed"
const untouchedStatus = (task) =>
  task.startsWith('Review') ? 'Not reviewed' : 'Not completed'

/** Every task done: evidence Passed, public listing Completed. */
export const COMPLETE_STATUSES = Object.fromEntries(
  ALL_TASKS.map((task) => [
    task,
    task.startsWith('Review') ? 'Passed' : 'Completed'
  ])
)

/** Checks every task's status; tasks not named in `expected` must still be untouched. */
export async function verifyTaskStatuses(expected) {
  const statuses = await getTaskStatuses()
  const wanted = Object.fromEntries(
    ALL_TASKS.map((task) => [task, expected[task] ?? untouchedStatus(task)])
  )
  expect(statuses).toEqual(wanted)
}

/** Opens an evidence review from the appliance review page, ending on the task's own page. */
export async function openEvidenceReview(applianceName, key) {
  const { task, page } = EVIDENCE_REVIEWS[key]
  await ApplianceReview.openTask(task)
  await page.verifyPageLoaded(applianceName)
}

export async function passEvidence(applianceName, key) {
  await openEvidenceReview(applianceName, key)
  await EVIDENCE_REVIEWS[key].pass()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus(EVIDENCE_REVIEWS[key].task, 'Passed')
}

export async function failEvidence(applianceName, key) {
  await openEvidenceReview(applianceName, key)
  await EVIDENCE_REVIEWS[key].page.markAsFailed()
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus(EVIDENCE_REVIEWS[key].task, 'Failed')
}

export async function passTestReports(applianceName) {
  await passEvidence(applianceName, 'testReports')
}

export async function passDocumentationReviews(applianceName) {
  for (const key of EVIDENCE_KEYS) {
    await passEvidence(applianceName, key)
  }
}

// Public listing tasks, each completed from its own page
const LISTING_TASKS = {
  applianceDetails: {
    task: 'Check appliance details',
    complete: async (applianceName, submitted) => {
      await ApplianceDetails.verifyPageLoaded(applianceName)
      const detail = (label) => ApplianceDetails.getApplianceDetail(label)
      expect(await detail('Model name')).toBe(applianceName)
      expect(await detail('Model number (optional)')).toBe(
        submitted.modelNumber
      )
      expect(await detail('Appliance type')).toBe(submitted.applianceType)
      expect(await detail('Nominal (thermal) output')).toBe(
        `${submitted.nominalOutput} kW`
      )
      await ApplianceDetails.markAsCompleted()
    }
  },
  permittedFuels: {
    task: 'Check permitted fuels',
    complete: async (applianceName) => {
      await PermittedFuel.verifyPageLoaded(applianceName)
      // Permitted fuels are pre-filled from the application; the wood answer must still be given
      expect(await PermittedFuel.getPermittedFuels()).not.toBe('')
      await PermittedFuel.markBurnsWoodYes()
      await PermittedFuel.markAsCompleted()
    }
  },
  additionalConditions: {
    task: 'Enter additional conditions',
    complete: async (applianceName) => {
      await AdditionalConditions.verifyPageLoaded(applianceName)
      await AdditionalConditions.enterAdditionalConditions(
        review.additionalConditions
      )
      await AdditionalConditions.saveAndMarkAsCompleted()
    }
  }
}

export const LISTING_KEYS = Object.keys(LISTING_TASKS)

export const listingTask = (key) => LISTING_TASKS[key].task

export async function completeListingTask(applianceName, key, submitted) {
  const { task, complete } = LISTING_TASKS[key]
  await ApplianceReview.openTask(task)
  await complete(applianceName, submitted)
  await ApplianceReview.verifyPageLoaded(applianceName)
  await verifyTaskStatus(task, 'Completed')
}

/**
 * Checks the appliance details against what the manufacturer submitted, then completes the
 * three public listing tasks.
 */
export async function verifyAndCompletePublicListing(applianceName, submitted) {
  for (const key of LISTING_KEYS) {
    await completeListingTask(applianceName, key, submitted)
  }
}

/**
 * Selects Accept on an appliance that cannot be accepted yet, checks the Incomplete review page,
 * and returns to the appliance review. Returns the reasons the page gave.
 */
export async function attemptAcceptanceBlocked(applianceName) {
  await ApplianceReview.acceptAppliance()

  await IncompleteReview.verifyPageLoaded()
  await IncompleteReview.verifyApplianceCannotBeAccepted(applianceName)
  const reasons = await IncompleteReview.getBlockingReasons()
  await IncompleteReview.returnToReview()
  await ApplianceReview.verifyPageLoaded(applianceName)
  return reasons
}

/** Accepts a fully reviewed appliance and checks the application page shows it Accepted. */
export async function acceptReviewedAppliance({
  applicationReference,
  applianceName
}) {
  await ApplianceReview.acceptAppliance()

  await ApplicationReview.verifyPageLoaded(applicationReference)
  const status = await ApplicationReview.getApplianceStatus(applianceName)
  expect(status).toBe('Accepted')
}

/**
 * Reviews one appliance from the application review page to acceptance, ending back on the
 * application review page.
 */
export async function reviewAndAcceptAppliance({
  applicationReference,
  applianceName,
  submitted
}) {
  await ApplicationReview.startApplianceReview(applianceName)
  await ApplianceReview.verifyPageLoaded(applianceName)

  await passDocumentationReviews(applianceName)
  await verifyAndCompletePublicListing(applianceName, submitted)
  await acceptReviewedAppliance({ applicationReference, applianceName })
}
