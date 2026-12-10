import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import {
  BLOCKING_REASONS,
  PARTIAL_STATUS
} from '../testData/appliance.blocked.messages.js'
import { KNOWN_DEFECTS } from '../testData/knownDefects.js'
import { applianceReviewDefaults as review } from '../testData/appliance.review.defaults.js'
import * as data from '../testData/appliance.review.validation.js'
import {
  EDITED_TEST_RESULTS,
  VERSION_NAME
} from '../testData/appliance.resume.data.js'
import { knownDefect } from '../utils/knownDefect.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import {
  COMPLETE_STATUSES,
  acceptReviewedAppliance,
  attemptAcceptanceBlocked,
  completeListingTask,
  evidenceTask,
  failEvidence,
  passDocumentationReviews,
  passEvidence,
  reviewAndAcceptAppliance,
  verifyAndCompletePublicListing,
  verifyTaskStatuses
} from '../reviewFlows/appliance.review.flow.js'
import {
  rejectAppliance,
  startReview,
  submitApplication
} from '../reviewFlows/appliance.application.flow.js'
import {
  verifyContinueBlocked,
  verifyOutcomeFor
} from '../reviewFlows/appliance.application.decision.flow.js'
import {
  comeBackLaterFromApplication,
  editSavedManualTitle,
  editSavedTestResults,
  passInstructionManualWithVersion,
  reopenAppliance,
  resumeFromInProgressList,
  resumeInFreshSession,
  saveApplianceAndLeave,
  verifyResumedFormsStillValidate,
  verifySavedEntries,
  verifySavedManual,
  verifySavedTestResults,
  verifyTestResultsNotEntered,
  verifyUnsavedEntriesAreDiscarded
} from '../reviewFlows/appliance.resume.flow.js'
import {
  verifyApplicationClosed,
  verifyPendingRecord,
  verifyRejectedRecord
} from '../reviewFlows/appliance.records.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import IncompleteApplication from '../page-objects/hetasAdmin/hetas.admin.incompleteApplicationReview.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'

const DATASET = 'saveResumeApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const BOTH_REASONS = [BLOCKING_REASONS.documents, BLOCKING_REASONS.listing]
const ENTRY_KEYS = [
  'testReports',
  'instructionManual',
  'permittedFuels',
  'additionalConditions'
]

const TEST_REPORTS = evidenceTask('testReports')
const TECHNICAL_DRAWINGS = evidenceTask('technicalDrawings')
const CONFORMITY_MARK = evidenceTask('conformityMark')

// The subset of tasks the partly reviewed appliance has done when it is first saved
const SAVED_SUBSET = {
  [TEST_REPORTS]: 'Passed',
  [TECHNICAL_DRAWINGS]: 'Passed',
  'Check appliance details': 'Completed'
}
const FAILED_TEST_REPORTS = { ...COMPLETE_STATUSES, [TEST_REPORTS]: 'Failed' }

/**
 * EAFEA-376-E2E-007 - a review is left part-way and resumed, first by saving an appliance's
 * tasks, then by coming back to the application later, then in a new browser session. Appliances
 * carry a `role`: in the mixed scenario one is partly reviewed, one is accepted before any save
 * and one is untouched; the single-appliance scenario covers the boundaries of nothing done, a
 * failed review and everything done but undecided; the paired scenario saves two appliances
 * separately, checks resumed forms still validate and edits saved entries. Tests share one
 * application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-007 Save and resume across appliance and application levels (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const accepted = appliances.filter(({ decision }) => decision === 'accept')
    const rejected = appliances.filter(({ decision }) => decision === 'reject')
    const roleOf = (role) =>
      appliances.find((appliance) => appliance.role === role)

    let applicationReference
    let applicationReviewUrl
    let reviewer
    let applianceNames = new Map()

    const nameOf = (appliance) => applianceNames.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)

    const openAppliance = async (appliance) => {
      await openApplicationReview()
      await reopenAppliance(nameOf(appliance))
    }

    // Decided appliances show their decision; the rest, whatever their progress, are still undecided
    const verifyDecisions = async (decided) => {
      await openApplicationReview()
      for (const appliance of appliances) {
        const status = await ApplicationReview.getApplianceStatus(
          nameOf(appliance)
        )
        if (decided.includes(appliance)) {
          expect(status).toBe(
            appliance.decision === 'accept' ? 'Accepted' : 'Rejected'
          )
        } else {
          expect(['Accepted', 'Rejected']).not.toContain(status)
        }
      }
    }

    const verifyBlocked = async (appliance, expectedReasons) => {
      const reasons = await attemptAcceptanceBlocked(nameOf(appliance))
      for (const reason of expectedReasons) {
        expect(reasons).toContain(reason)
      }
    }

    const verifyBlockedAtApplicationLevel = async () => {
      await openApplicationReview()
      await verifyContinueBlocked()
      await IncompleteApplication.verifyReturnsToApplication(
        applicationReference
      )
    }

    // Continue to the finish-review page, submit, and check the records the decisions produced
    const finishApplicationAndVerifyRecords = async () => {
      await openApplicationReview()
      await ApplicationReview.continueToNextStep()
      await verifyOutcomeFor(appliances, nameOf)

      await Outcome.submitForApproval()
      await Complete.verifyPageLoaded(applicationReference)

      for (const appliance of accepted) {
        await verifyPendingRecord({
          modelName: appliance.modelName,
          applianceName: nameOf(appliance),
          applicationReference
        })
      }
      for (const appliance of rejected) {
        await verifyRejectedRecord({
          modelName: appliance.modelName,
          applianceName: nameOf(appliance),
          applicationReference,
          reviewer
        })
      }
      await verifyApplicationClosed(applicationReference)
    }

    beforeEach(() => {
      allure.addFeature('HETAS admin - appliance certification')
      allure.addStory('EAFEA-376-E2E-007 Save and resume')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application has the scenario appliances and the dashboard is available', async () => {
        expect(appliances.length).toBeGreaterThan(0)
        for (const appliance of appliances) {
          expect(appliance.role).toBeTruthy()
        }

        await Dashboard.open()
        await Dashboard.verifyPageLoaded()
      })

      it('Precondition: the manufacturer submits the application and it appears as New with every appliance', async () => {
        applicationReference = await submitApplication(application)
      })

      it('Precondition: HETAS starts the review and every appliance is Not started', async () => {
        const started = await startReview(applicationReference, application)
        applicationReviewUrl = started.applicationReviewUrl
        applianceNames = started.applianceNames
        reviewer = started.reviewer
      })
    })

    const partial = roleOf('partial')
    if (partial) {
      const early = roleOf('accepted-early')
      const untouched = roleOf('untouched')
      const partialName = () => nameOf(partial)

      describe('Step 2: complete a subset of tasks and Save and come back later', () => {
        labelSeverity('critical')

        it('Setup: HETAS reviews and accepts one appliance in full before any save', async () => {
          await openApplicationReview()

          await reviewAndAcceptAppliance({
            applicationReference,
            applianceName: nameOf(early),
            submitted: early
          })
        })

        it('Step 2: HETAS completes a subset of the tasks and selects Save and come back later', async () => {
          await openAppliance(partial)

          await passEvidence(partialName(), 'testReports')
          await passEvidence(partialName(), 'technicalDrawings')
          await completeListingTask(partialName(), 'applianceDetails', partial)
          await verifyTaskStatuses(SAVED_SUBSET)

          await saveApplianceAndLeave(applicationReference)
        })

        it('Saved tasks keep their status and their entries when the appliance is reopened', async () => {
          await openAppliance(partial)

          await verifyTaskStatuses(SAVED_SUBSET)
          await verifySavedEntries(partialName(), ['testReports'])
        })

        it('Negative: text typed into the other tasks and not saved is discarded', async () => {
          await openAppliance(partial)

          await verifyUnsavedEntriesAreDiscarded(partialName())

          await verifyTaskStatuses(SAVED_SUBSET)
        })

        it('Negative: Save and come back later is not a decision, so Accept stays blocked', async () => {
          await openAppliance(partial)

          await verifyBlocked(partial, BOTH_REASONS)

          await verifyTaskStatuses(SAVED_SUBSET)
          await verifyDecisions([early])
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.partialReviewStillNotStarted, async () => {
          await openApplicationReview()

          const status =
            await ApplicationReview.getApplianceStatus(partialName())
          expect(status).toBe(PARTIAL_STATUS)
        })

        it('Boundary: saving an appliance with no task completed keeps every task untouched', async () => {
          await openAppliance(untouched)

          await saveApplianceAndLeave(applicationReference)

          await openAppliance(untouched)
          await verifyTaskStatuses({})
        })
      })

      describe('Step 3: Come back to this later at application level', () => {
        labelSeverity('critical')

        it('Step 3: the application is listed In progress for the same reviewer and every decision is kept', async () => {
          await openApplicationReview()

          await comeBackLaterFromApplication({
            applicationReference,
            reviewer
          })

          await resumeFromInProgressList(applicationReference)
          await verifyDecisions([early])
        })

        it('Boundary: coming back later a second time changes nothing', async () => {
          await comeBackLaterFromApplication({
            applicationReference,
            reviewer
          })

          await resumeFromInProgressList(applicationReference)
          await verifyDecisions([early])
        })
      })

      describe('Step 4: continue the review as a returning reviewer', () => {
        labelSeverity('critical')

        it('Step 4: a new session finds the application under In progress and Continue review opens it', async () => {
          await resumeInFreshSession(applicationReference)

          await verifyDecisions([early])
        })

        it('Every saved task and entry survived the new session', async () => {
          await openAppliance(partial)

          await verifyTaskStatuses(SAVED_SUBSET)
          await verifySavedEntries(partialName(), ['testReports'])
        })

        it('Negative: Continue is blocked while the other appliances are undecided', async () => {
          await verifyBlockedAtApplicationLevel()

          await verifyDecisions([early])
        })
      })

      describe('Step 5: finish the remaining tasks and complete the application', () => {
        labelSeverity('critical')

        it('Step 5: HETAS finishes the remaining tasks and accepts the appliance', async () => {
          await openAppliance(partial)

          await passEvidence(partialName(), 'conformityMark')
          await passEvidence(partialName(), 'instructionManual')
          await completeListingTask(partialName(), 'permittedFuels', partial)
          await completeListingTask(
            partialName(),
            'additionalConditions',
            partial
          )

          await verifyTaskStatuses(COMPLETE_STATUSES)
          await verifySavedEntries(partialName(), ENTRY_KEYS)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: partialName()
          })
        })

        it('HETAS rejects the appliance that was never touched', async () => {
          await openApplicationReview()

          await rejectAppliance({
            applicationReference,
            applianceName: nameOf(untouched)
          })

          await verifyDecisions(appliances)
        })

        it('Continue finishes the application, which is submitted with the right records', async () => {
          await finishApplicationAndVerifyRecords()
        })
      })
    }

    const boundary = roleOf('boundary')
    if (boundary) {
      const boundaryName = () => nameOf(boundary)

      describe('Step 2: save with no task completed', () => {
        labelSeverity('critical')

        it('Boundary: Save and come back later with nothing done keeps every task untouched', async () => {
          await openAppliance(boundary)

          await saveApplianceAndLeave(applicationReference)

          await openAppliance(boundary)
          await verifyTaskStatuses({})
        })

        it('Negative: an appliance with nothing done cannot be accepted', async () => {
          await verifyBlocked(boundary, BOTH_REASONS)

          await verifyTaskStatuses({})
        })
      })

      describe('Step 3: Come back to this later with nothing decided', () => {
        labelSeverity('critical')

        it('Step 3: the application stays In progress for the same reviewer and the appliance is still untouched', async () => {
          await openApplicationReview()

          await comeBackLaterFromApplication({
            applicationReference,
            reviewer
          })

          await resumeFromInProgressList(applicationReference)
          await openAppliance(boundary)
          await verifyTaskStatuses({})
        })
      })

      describe('Step 4: every task done and a review failed, saved, then resumed in a new session', () => {
        labelSeverity('critical')

        it('HETAS completes every task, fails the test reports and selects Save and come back later', async () => {
          await openAppliance(boundary)

          await passDocumentationReviews(boundaryName())
          await verifyAndCompletePublicListing(boundaryName(), boundary)
          await failEvidence(boundaryName(), 'testReports')
          await verifyTaskStatuses(FAILED_TEST_REPORTS)

          await saveApplianceAndLeave(applicationReference)
        })

        it('Step 4: a new session shows the failed review and Accept stays blocked', async () => {
          await resumeInFreshSession(applicationReference)

          await openAppliance(boundary)
          await verifyTaskStatuses(FAILED_TEST_REPORTS)
          await verifyBlocked(boundary, [BLOCKING_REASONS.documents])
          await verifyTaskStatuses(FAILED_TEST_REPORTS)
        })

        it('Negative: Continue is blocked while the appliance is undecided', async () => {
          await verifyBlockedAtApplicationLevel()

          await verifyDecisions([])
        })

        it('Recovery: valid evidence passes the failed review and every saved entry is intact', async () => {
          await openAppliance(boundary)

          await passEvidence(boundaryName(), 'testReports')

          await verifyTaskStatuses(COMPLETE_STATUSES)
          await verifySavedEntries(boundaryName(), ENTRY_KEYS)
          await saveApplianceAndLeave(applicationReference)
        })
      })

      describe('Step 5: every task done but undecided, then complete the application', () => {
        labelSeverity('critical')

        it('Boundary: coming back later with every task complete keeps the review intact', async () => {
          await openApplicationReview()

          await comeBackLaterFromApplication({
            applicationReference,
            reviewer
          })

          await resumeFromInProgressList(applicationReference)
          await openAppliance(boundary)
          await verifyTaskStatuses(COMPLETE_STATUSES)
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.partialReviewStillNotStarted, async () => {
          await openApplicationReview()

          const status =
            await ApplicationReview.getApplianceStatus(boundaryName())
          expect(status).toBe(PARTIAL_STATUS)
        })

        it('Step 5: HETAS accepts the appliance and completes the application', async () => {
          await openAppliance(boundary)

          await acceptReviewedAppliance({
            applicationReference,
            applianceName: boundaryName()
          })

          await finishApplicationAndVerifyRecords()
        })
      })
    }

    const partialA = roleOf('partial-a')
    const partialB = roleOf('partial-b')
    if (partialA && partialB) {
      const nameA = () => nameOf(partialA)
      const nameB = () => nameOf(partialB)
      const savedA = {
        [TEST_REPORTS]: 'Passed',
        'Review instruction manual': 'Passed',
        'Enter additional conditions': 'Completed'
      }
      const savedB = {
        [TECHNICAL_DRAWINGS]: 'Passed',
        [CONFORMITY_MARK]: 'Passed',
        'Check permitted fuels': 'Completed'
      }
      const longTitle = data.characters(data.MANUAL_TITLE_LIMIT)

      describe('Step 2: Come back to this later before any appliance is started', () => {
        labelSeverity('critical')

        it('Boundary: with no appliance touched the application stays In progress and every appliance is untouched', async () => {
          await openApplicationReview()

          await comeBackLaterFromApplication({
            applicationReference,
            reviewer
          })

          await resumeFromInProgressList(applicationReference)
          await verifyDecisions([])
          for (const appliance of [partialA, partialB]) {
            await openAppliance(appliance)
            await verifyTaskStatuses({})
          }
        })
      })

      describe('Step 2: two appliances each save their own subset of tasks', () => {
        labelSeverity('critical')

        it('HETAS saves the first appliance with test results, a manual with a version name and additional conditions', async () => {
          await openAppliance(partialA)

          await passEvidence(nameA(), 'testReports')
          await passInstructionManualWithVersion(nameA())
          await completeListingTask(nameA(), 'additionalConditions', partialA)
          await verifyTaskStatuses(savedA)

          await saveApplianceAndLeave(applicationReference)
        })

        it('HETAS saves the second appliance with technical drawings, the conformity mark and permitted fuels', async () => {
          await openAppliance(partialB)

          await passEvidence(nameB(), 'technicalDrawings')
          await passEvidence(nameB(), 'conformityMark')
          await completeListingTask(nameB(), 'permittedFuels', partialB)
          await verifyTaskStatuses(savedB)

          await saveApplianceAndLeave(applicationReference)
        })

        it('Boundary: each appliance keeps only its own progress and entries', async () => {
          await openAppliance(partialA)
          await verifyTaskStatuses(savedA)

          await openAppliance(partialB)
          await verifyTaskStatuses(savedB)
          await verifyTestResultsNotEntered(nameB())
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.partialReviewStillNotStarted, async () => {
          await openApplicationReview()

          const status = await ApplicationReview.getApplianceStatus(nameA())
          expect(status).toBe(PARTIAL_STATUS)
        })
      })

      describe('Steps 3 and 4: resume in a new session', () => {
        labelSeverity('critical')

        it('A new session restores both appliances with every saved entry, including the manual version', async () => {
          await resumeInFreshSession(applicationReference)

          await openAppliance(partialA)
          await verifyTaskStatuses(savedA)
          await verifySavedEntries(nameA(), [
            'testReports',
            'instructionManualWithVersion',
            'additionalConditions'
          ])
          await openAppliance(partialB)
          await verifyTaskStatuses(savedB)
          await verifySavedEntries(nameB(), ['permittedFuels'])
        })

        it('Negative: resumed forms still reject invalid input and keep what was saved', async () => {
          await openAppliance(partialA)

          await verifyResumedFormsStillValidate(nameA())

          await verifyTaskStatuses(savedA)
          await verifySavedEntries(nameA(), [
            'testReports',
            'instructionManualWithVersion',
            'additionalConditions'
          ])
        })

        it('Edit after resume: changed test results and a manual title at the 200-character limit are saved', async () => {
          await openAppliance(partialA)

          await editSavedTestResults(nameA(), EDITED_TEST_RESULTS)
          await editSavedManualTitle(nameA(), longTitle)

          await verifyTaskStatuses(savedA)
          await saveApplianceAndLeave(applicationReference)
        })

        it('The edits survive another new session', async () => {
          await resumeInFreshSession(applicationReference)

          await openAppliance(partialA)
          await verifySavedTestResults(nameA(), EDITED_TEST_RESULTS)
          await verifySavedManual(nameA(), {
            title: longTitle,
            date: review.instructionManual.publicationDate,
            version: VERSION_NAME
          })
        })

        it('Negative: Continue is blocked while the appliances are undecided', async () => {
          await verifyBlockedAtApplicationLevel()

          await verifyDecisions([])
        })
      })

      describe('Step 5: finish the remaining tasks and complete the application', () => {
        labelSeverity('critical')

        it('HETAS finishes the first appliance and accepts it', async () => {
          await openAppliance(partialA)

          await passEvidence(nameA(), 'technicalDrawings')
          await passEvidence(nameA(), 'conformityMark')
          await completeListingTask(nameA(), 'applianceDetails', partialA)
          await completeListingTask(nameA(), 'permittedFuels', partialA)

          await verifyTaskStatuses(COMPLETE_STATUSES)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: nameA()
          })
        })

        it('HETAS finishes the second appliance and accepts it', async () => {
          await openAppliance(partialB)

          await passEvidence(nameB(), 'testReports')
          await passEvidence(nameB(), 'instructionManual')
          await completeListingTask(nameB(), 'applianceDetails', partialB)
          await completeListingTask(
            nameB(),
            'additionalConditions',
            partialB
          )

          await verifyTaskStatuses(COMPLETE_STATUSES)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: nameB()
          })
        })

        it('Continue finishes the application, which is submitted with the right records', async () => {
          await finishApplicationAndVerifyRecords()
        })
      })
    }
  })
}
