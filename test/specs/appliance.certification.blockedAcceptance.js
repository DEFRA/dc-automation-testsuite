import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import * as data from '../testData/appliance.review.validation.js'
import {
  BLOCKING_REASONS,
  PARTIAL_STATUS
} from '../testData/appliance.blocked.messages.js'
import { OUTCOME_SECTIONS } from '../testData/appliance.outcome.messages.js'
import { KNOWN_DEFECTS } from '../testData/knownDefects.js'
import { knownDefect } from '../utils/knownDefect.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import {
  ALL_TASKS,
  acceptReviewedAppliance,
  attemptAcceptanceBlocked,
  completeListingTask,
  evidenceTask,
  failEvidence,
  openEvidenceReview,
  passDocumentationReviews,
  passEvidence,
  verifyAndCompletePublicListing,
  verifyTaskStatus,
  verifyTaskStatuses
} from '../reviewFlows/appliance.review.flow.js'
import {
  startReview,
  submitApplication,
  verifyApplianceStatuses
} from '../reviewFlows/appliance.application.flow.js'
import {
  verifyPendingRecord,
  verifyRejectedRecord
} from '../reviewFlows/appliance.records.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceDetail.page.js'
import TestReports from '../page-objects/hetasAdmin/hetas.admin.reviewTestReports.page.js'
import InstructionManual from '../page-objects/hetasAdmin/hetas.admin.reviewInstructionManual.page.js'
import ErrorSummary from '../page-objects/hetasAdmin/errorSummary.component.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'

const DATASET = 'blockedAcceptanceApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const BOTH_REASONS = [BLOCKING_REASONS.documents, BLOCKING_REASONS.listing]

// Every task done: evidence Passed, public listing Completed
const allDone = Object.fromEntries(
  ALL_TASKS.map((task) => [
    task,
    task.startsWith('Review') ? 'Passed' : 'Completed'
  ])
)
const allDoneExcept = (overrides) => ({ ...allDone, ...overrides })

const TEST_REPORTS = evidenceTask('testReports')
const TECHNICAL_DRAWINGS = evidenceTask('technicalDrawings')
const CONFORMITY_MARK = evidenceTask('conformityMark')
const INSTRUCTION_MANUAL = evidenceTask('instructionManual')

/**
 * EAFEA-376-E2E-005 - acceptance is blocked while review tasks are incomplete or evidence has
 * failed, and succeeds once every task is complete and passed. Appliances in the dataset carry a
 * `role` that picks the journey they follow: the primary `journey` runs steps 2 to 7 in order and
 * the others cover the other missing tasks and the other failed evidence. Tests share one
 * application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-005 Acceptance blocked then recovery (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const accepted = appliances.filter(({ decision }) => decision === 'accept')
    const rejected = appliances.filter(({ decision }) => decision === 'reject')

    let applicationReference
    let applicationReviewUrl
    let reviewer
    let applianceNames = new Map()

    const nameOf = (appliance) => applianceNames.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)

    const withRole = (role, define) => {
      const appliance = appliances.find((candidate) => candidate.role === role)
      if (appliance) {
        define(appliance)
      }
    }

    const openAppliance = async (appliance) => {
      await openApplicationReview()
      await ApplicationReview.startApplianceReview(nameOf(appliance))
      await ApplianceReview.verifyPageLoaded(nameOf(appliance))
    }

    // Selects Accept and checks the page blocks it, naming at least the expected requirements
    const verifyBlocked = async (appliance, expectedReasons) => {
      const reasons = await attemptAcceptanceBlocked(nameOf(appliance))
      for (const reason of expectedReasons) {
        expect(reasons).toContain(reason)
      }
      return reasons
    }

    // A blocked or failed appliance has not been decided, whatever its progress
    const verifyUndecided = async (appliance) => {
      await openApplicationReview()
      const status = await ApplicationReview.getApplianceStatus(
        nameOf(appliance)
      )
      expect(['Accepted', 'Rejected']).not.toContain(status)
    }

    beforeEach(() => {
      allure.addFeature('HETAS admin - appliance certification')
      allure.addStory('EAFEA-376-E2E-005 Acceptance blocked then recovery')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application has several appliances with evidence and the dashboard is available', async () => {
        expect(appliances.length).toBeGreaterThan(1)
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

    withRole('journey', (appliance) => {
      const name = nameOf
      const submitted = appliance

      describe('Steps 2 and 3: an incomplete review cannot be accepted', () => {
        labelSeverity('critical')

        const afterStep2 = {
          [TEST_REPORTS]: 'Passed',
          [TECHNICAL_DRAWINGS]: 'Passed',
          'Check appliance details': 'Completed'
        }

        it('Step 2: HETAS passes some evidence and one listing task, leaving the rest untouched', async () => {
          await openAppliance(appliance)
          await verifyTaskStatuses({})

          await passEvidence(name(appliance), 'testReports')
          await passEvidence(name(appliance), 'technicalDrawings')
          await completeListingTask(
            name(appliance),
            'applianceDetails',
            submitted
          )

          await verifyTaskStatuses(afterStep2)
          await verifyTaskStatus(CONFORMITY_MARK, 'Not reviewed')
          await verifyTaskStatus(INSTRUCTION_MANUAL, 'Not reviewed')
          await verifyTaskStatus('Check permitted fuels', 'Not completed')
          await verifyTaskStatus('Enter additional conditions', 'Not completed')
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.partialReviewStillNotStarted, async () => {
          await openApplicationReview()

          const status = await ApplicationReview.getApplianceStatus(
            name(appliance)
          )
          expect(status).toBe(PARTIAL_STATUS)
        })

        it('Step 3: Accept is blocked, names both unmet requirements and changes nothing', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, BOTH_REASONS)

          await verifyTaskStatuses(afterStep2)
          await verifyUndecided(appliance)
        })
      })

      describe('Step 4: completing the missing tasks', () => {
        labelSeverity('critical')

        it('HETAS completes every missing task and every task is Passed or Completed', async () => {
          await openAppliance(appliance)

          await passEvidence(name(appliance), 'conformityMark')
          await passEvidence(name(appliance), 'instructionManual')
          await completeListingTask(
            name(appliance),
            'permittedFuels',
            submitted
          )
          await completeListingTask(
            name(appliance),
            'additionalConditions',
            submitted
          )

          await verifyTaskStatuses(allDone)
        })
      })

      describe('Steps 5 and 6: failed evidence blocks acceptance', () => {
        labelSeverity('critical')

        it('Step 5: marking the test reports Failed with every other task complete', async () => {
          await openAppliance(appliance)

          await failEvidence(name(appliance), 'testReports')

          await verifyTaskStatuses(allDoneExcept({ [TEST_REPORTS]: 'Failed' }))
        })

        it('Step 6: Accept is blocked by the failed evidence and changes nothing', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, [BLOCKING_REASONS.documents])

          await verifyTaskStatuses(allDoneExcept({ [TEST_REPORTS]: 'Failed' }))
          await verifyUndecided(appliance)
        })
      })

      describe('Step 7: recovery needs valid evidence', () => {
        labelSeverity('critical')

        const failed = allDoneExcept({ [TEST_REPORTS]: 'Failed' })
        const reportFields = data.testReportFields.map(({ label }) => label)

        // Opens the failed test reports, submits `values`, and leaves the page via Cancel
        const submitInvalidReport = async (values) => {
          await openAppliance(appliance)
          await openEvidenceReview(name(appliance), 'testReports')
          await TestReports.enterTestResults(values)
          await TestReports.markAsPassed()
        }

        it('Negative: empty test results cannot pass the review and it stays Failed', async () => {
          await submitInvalidReport(data.allTestReportFields(''))

          await ErrorSummary.verifyMessages(
            reportFields.map((label) => data.testReportMessages.required(label))
          )
          await TestReports.cancel()
          await verifyTaskStatuses(failed)
        })

        for (const [description, value] of data.nonNumericValues) {
          it(`Negative: ${description} in the test results cannot pass the review`, async () => {
            await submitInvalidReport(data.allTestReportFields(value))

            await ErrorSummary.verifyMessages(
              reportFields.map((label) =>
                data.testReportMessages.notANumber(label)
              )
            )
            await TestReports.cancel()
            await verifyTaskStatuses(failed)
          })
        }

        it('Negative: cancelling the review of failed evidence leaves it Failed', async () => {
          await openAppliance(appliance)
          await openEvidenceReview(name(appliance), 'testReports')
          await TestReports.cancel()

          await verifyTaskStatuses(failed)
        })

        it('Negative: Accept is still blocked after the invalid recovery attempts', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, [BLOCKING_REASONS.documents])
        })

        it('Step 7: valid evidence passes the review and the appliance is accepted', async () => {
          await openAppliance(appliance)

          await passEvidence(name(appliance), 'testReports')
          await verifyTaskStatuses(allDone)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: name(appliance)
          })
        })
      })
    })

    withRole('documents-incomplete', (appliance) => {
      const name = () => nameOf(appliance)

      describe('Documents incomplete: one document left Not reviewed', () => {
        labelSeverity('critical')

        it('Negative: with nothing reviewed Accept is blocked naming both requirements', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, BOTH_REASONS)

          await verifyTaskStatuses({})
          await verifyUndecided(appliance)
        })

        it('Setup: HETAS completes the public listing and passes three of the four documents', async () => {
          await openAppliance(appliance)

          await verifyAndCompletePublicListing(name(), appliance)
          await passEvidence(name(), 'testReports')
          await passEvidence(name(), 'technicalDrawings')
          await passEvidence(name(), 'conformityMark')

          await verifyTaskStatuses(
            allDoneExcept({ [INSTRUCTION_MANUAL]: 'Not reviewed' })
          )
        })

        it('Negative: cancelling the open instruction manual review leaves it Not reviewed', async () => {
          await openAppliance(appliance)
          await openEvidenceReview(name(), 'instructionManual')
          await InstructionManual.cancel()

          await verifyTaskStatuses(
            allDoneExcept({ [INSTRUCTION_MANUAL]: 'Not reviewed' })
          )
        })

        it('Negative: Accept is blocked by the missing document', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, [BLOCKING_REASONS.documents])

          await verifyTaskStatuses(
            allDoneExcept({ [INSTRUCTION_MANUAL]: 'Not reviewed' })
          )
          await verifyUndecided(appliance)
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.blockedReasonsAlwaysBoth, async () => {
          await openAppliance(appliance)

          const reasons = await attemptAcceptanceBlocked(name())

          expect(reasons).not.toContain(BLOCKING_REASONS.listing)
        })

        it('Recovery: passing the last document allows the appliance to be accepted', async () => {
          await openAppliance(appliance)

          await passEvidence(name(), 'instructionManual')
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: name()
          })
        })
      })
    })

    withRole('listing-incomplete', (appliance) => {
      const name = () => nameOf(appliance)
      const missingFuels = allDoneExcept({
        'Check permitted fuels': 'Not completed'
      })

      describe('Listing incomplete: one public listing task left Not completed', () => {
        labelSeverity('critical')

        it('Setup: HETAS passes every document and completes two of the three listing tasks', async () => {
          await openAppliance(appliance)

          await passDocumentationReviews(name())
          await completeListingTask(name(), 'applianceDetails', appliance)
          await completeListingTask(name(), 'additionalConditions', appliance)

          await verifyTaskStatuses(missingFuels)
        })

        it('Negative: Accept is blocked by the missing listing task', async () => {
          await openAppliance(appliance)

          await verifyBlocked(appliance, [BLOCKING_REASONS.listing])

          await verifyTaskStatuses(missingFuels)
          await verifyUndecided(appliance)
        })

        it('Boundary: Save and come back later keeps every task status', async () => {
          await openAppliance(appliance)
          await ApplianceReview.saveAndComeBackLater()

          await ApplicationReview.verifyPageLoaded(applicationReference)
          await openAppliance(appliance)
          await verifyTaskStatuses(missingFuels)
        })

        it('Recovery: completing the last listing task allows the appliance to be accepted', async () => {
          await openAppliance(appliance)

          await completeListingTask(name(), 'permittedFuels', appliance)
          await verifyTaskStatuses(allDone)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: name()
          })
        })
      })
    })

    // One appliance per evidence type: fail it with everything else complete, then recover
    for (const key of [
      'technicalDrawings',
      'conformityMark',
      'instructionManual'
    ]) {
      withRole(`fail-${key}`, (appliance) => {
        const name = () => nameOf(appliance)
        const task = evidenceTask(key)

        describe(`Failed evidence: ${task}`, () => {
          labelSeverity('critical')

          it(`Step 5: marking "${task}" Failed with every other task complete`, async () => {
            await openAppliance(appliance)

            await passDocumentationReviews(name())
            await verifyAndCompletePublicListing(name(), appliance)
            await failEvidence(name(), key)

            await verifyTaskStatuses(allDoneExcept({ [task]: 'Failed' }))
          })

          it('Step 6: Accept is blocked by the failed evidence and changes nothing', async () => {
            await openAppliance(appliance)

            await verifyBlocked(appliance, [BLOCKING_REASONS.documents])

            await verifyTaskStatuses(allDoneExcept({ [task]: 'Failed' }))
            await verifyUndecided(appliance)
          })

          if (key === 'instructionManual') {
            it('Negative: a manual without a title cannot pass the review and it stays Failed', async () => {
              await openAppliance(appliance)
              await openEvidenceReview(name(), key)
              await InstructionManual.enterManualTitle('')
              await InstructionManual.markAsPassed()

              await expect(ErrorSummary.summary).toBeDisplayed()
              expect(await ErrorSummary.getMessages()).toContain(
                data.manualMessages.title
              )
              await InstructionManual.cancel()
              await verifyTaskStatuses(allDoneExcept({ [task]: 'Failed' }))
            })
          }

          it('Step 7: valid evidence passes the review and the appliance is accepted', async () => {
            await openAppliance(appliance)

            await passEvidence(name(), key)
            await verifyTaskStatuses(allDone)
            await acceptReviewedAppliance({
              applicationReference,
              applianceName: name()
            })
          })
        })
      })
    }

    withRole('fail-multiple', (appliance) => {
      const name = () => nameOf(appliance)
      const failedKeys = ['testReports', 'technicalDrawings', 'conformityMark']

      describe('Failed evidence: several reviews failed at once', () => {
        labelSeverity('critical')

        it('Setup: HETAS fails three evidence reviews with every other task complete', async () => {
          await openAppliance(appliance)

          await passDocumentationReviews(name())
          await verifyAndCompletePublicListing(name(), appliance)
          for (const key of failedKeys) {
            await failEvidence(name(), key)
          }

          await verifyTaskStatuses(
            allDoneExcept({
              [TEST_REPORTS]: 'Failed',
              [TECHNICAL_DRAWINGS]: 'Failed',
              [CONFORMITY_MARK]: 'Failed'
            })
          )
        })

        it('Boundary: Accept stays blocked until the last failed review is passed', async () => {
          await openAppliance(appliance)

          for (const key of failedKeys.slice(0, -1)) {
            await passEvidence(name(), key)
            await verifyBlocked(appliance, [BLOCKING_REASONS.documents])
          }
          await verifyTaskStatuses(
            allDoneExcept({ [CONFORMITY_MARK]: 'Failed' })
          )
        })

        it('Recovery: passing the last failed review allows the appliance to be accepted', async () => {
          await openAppliance(appliance)

          await passEvidence(name(), failedKeys.at(-1))
          await verifyTaskStatuses(allDone)
          await acceptReviewedAppliance({
            applicationReference,
            applianceName: name()
          })
        })
      })
    })

    withRole('fail-then-reject', (appliance) => {
      const name = () => nameOf(appliance)

      describe('Failed evidence: the appliance is rejected instead of recovered', () => {
        labelSeverity('critical')

        it('HETAS fails the instruction manual and Accept is blocked', async () => {
          await openAppliance(appliance)

          await passDocumentationReviews(name())
          await verifyAndCompletePublicListing(name(), appliance)
          await failEvidence(name(), 'instructionManual')

          await verifyBlocked(appliance, [BLOCKING_REASONS.documents])
        })

        it('Boundary: a failed appliance can still be rejected', async () => {
          await openAppliance(appliance)
          await ApplianceReview.rejectAppliance()

          await ApplicationReview.verifyPageLoaded(applicationReference)
          const status = await ApplicationReview.getApplianceStatus(name())
          expect(status).toBe('Rejected')
        })
      })
    })

    describe('Outcome and downstream records', () => {
      labelSeverity('critical')

      const decisionStatus = (appliance) =>
        appliance.decision === 'accept' ? 'Accepted' : 'Rejected'

      it('Every appliance has its final decision on the application page', async () => {
        await openApplicationReview()

        await verifyApplianceStatuses(
          new Map(
            appliances.map((appliance) => [
              nameOf(appliance),
              decisionStatus(appliance)
            ])
          )
        )
      })

      it('Continue lists the recovered appliances as suitable and offers submission', async () => {
        await ApplicationReview.continueToNextStep()

        await Outcome.verifyPageLoaded()
        const suitableNames = accepted.map(nameOf).sort()
        if (rejected.length === 0) {
          expect([...(await Outcome.getSuitableAppliances())].sort()).toEqual(
            suitableNames
          )
        } else {
          expect(
            [
              ...(await Outcome.getSectionAppliances(OUTCOME_SECTIONS.suitable))
            ].sort()
          ).toEqual(suitableNames)
          expect(
            [
              ...(await Outcome.getSectionAppliances(
                OUTCOME_SECTIONS.unsuitable
              ))
            ].sort()
          ).toEqual(rejected.map(nameOf).sort())
        }
        await Outcome.verifyReadyForGovernmentApproval()
      })

      it('HETAS submits for approval and the review completes', async () => {
        await Outcome.submitForApproval()

        await Complete.verifyPageLoaded(applicationReference)
      })

      it('Each accepted appliance has one Pending record sent to every country', async () => {
        for (const appliance of accepted) {
          await verifyPendingRecord({
            modelName: appliance.modelName,
            applianceName: nameOf(appliance),
            applicationReference
          })
        }
      })

      if (rejected.length > 0) {
        it('Each rejected appliance has one Rejected record that was never sent to governments', async () => {
          for (const appliance of rejected) {
            await verifyRejectedRecord({
              modelName: appliance.modelName,
              applianceName: nameOf(appliance),
              applicationReference,
              reviewer
            })
          }
        })
      }
    })
  })
}
