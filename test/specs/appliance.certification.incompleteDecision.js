import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import {
  BLOCKED_PATH,
  BLOCKED_PLURAL_MESSAGE,
  FINISH_PATH
} from '../testData/appliance.decision.messages.js'
import { PARTIAL_STATUS } from '../testData/appliance.blocked.messages.js'
import { KNOWN_DEFECTS } from '../testData/knownDefects.js'
import { knownDefect } from '../utils/knownDefect.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import { verifyTaskStatus } from '../reviewFlows/appliance.review.flow.js'
import {
  startReview,
  submitApplication,
  verifyApplianceStatuses
} from '../reviewFlows/appliance.application.flow.js'
import {
  decideAppliance,
  leaveUndecided,
  statusMap,
  verifyContinueBlocked,
  verifyNothingToSubmit,
  verifyOutcomeFor
} from '../reviewFlows/appliance.application.decision.flow.js'
import {
  verifyApplicationClosed,
  verifyPendingRecord,
  verifyRejectedRecord
} from '../reviewFlows/appliance.records.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import Applications from '../page-objects/hetasAdmin/hetas.admin.applianceApplications.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import IncompleteApplication from '../page-objects/hetasAdmin/hetas.admin.incompleteApplicationReview.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'

const DATASET = 'incompleteDecisionApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

/**
 * EAFEA-376-E2E-006 - an application is continued while an appliance has no final decision, the
 * review is blocked, and decisions are completed until the review can finish. Appliances with
 * `phase: 'before'` are decided before the first Continue and `phase: 'after'` ones are decided
 * after it; `reviewBeforeDeciding` gives an appliance a partial review. Tests share one
 * application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-006 Incomplete application decision recovery (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const decidedFirst = appliances.filter(({ phase }) => phase === 'before')
    const decidedLater = appliances.filter(({ phase }) => phase === 'after')
    const accepted = appliances.filter(({ decision }) => decision === 'accept')
    const rejected = appliances.filter(({ decision }) => decision === 'reject')
    const partiallyReviewed = decidedLater.filter(
      ({ reviewBeforeDeciding }) => reviewBeforeDeciding
    )

    let applicationReference
    let applicationReviewUrl
    let reviewer
    let applianceNames = new Map()

    const nameOf = (appliance) => applianceNames.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)
    const verifyStatuses = (decided) =>
      verifyApplianceStatuses(statusMap(appliances, decided, nameOf))

    // Continue, check the block, and return to the application review
    const verifyBlockedThenReturn = async () => {
      await verifyContinueBlocked()
      await IncompleteApplication.verifyReturnsToApplication(
        applicationReference
      )
    }

    beforeEach(() => {
      allure.addFeature('HETAS admin - appliance certification')
      allure.addStory('EAFEA-376-E2E-006 Incomplete application decision')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application has several appliances, some decided first and some later, and the dashboard is available', async () => {
        expect(appliances.length).toBeGreaterThan(1)
        expect(decidedFirst.length).toBeGreaterThan(0)
        expect(decidedLater.length).toBeGreaterThan(0)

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

    describe('Step 2: decide some appliances and leave others undecided', () => {
      labelSeverity('critical')

      it('Negative: with no decision made at all Continue is blocked', async () => {
        await openApplicationReview()

        await verifyBlockedThenReturn()

        await verifyStatuses([])
      })

      it('Step 2: HETAS decides the first appliances and leaves the rest without a final decision', async () => {
        await openApplicationReview()
        for (const appliance of decidedFirst) {
          await decideAppliance({
            applicationReference,
            appliance,
            applianceName: nameOf(appliance)
          })
        }
        for (const appliance of decidedLater) {
          await leaveUndecided({
            applicationReference,
            applianceName: nameOf(appliance),
            reviewFirst: Boolean(appliance.reviewBeforeDeciding)
          })
        }

        await openApplicationReview()
        await verifyStatuses(decidedFirst)
      })

      if (partiallyReviewed.length > 0) {
        it('Boundary: a partly reviewed appliance keeps its passed test reports and is still undecided', async () => {
          await openApplicationReview()
          await ApplicationReview.startApplianceReview(
            nameOf(partiallyReviewed[0])
          )

          await verifyTaskStatus('Review test reports', 'Passed')
          await verifyTaskStatus('Review technical drawings', 'Not reviewed')
        })

        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.partialReviewStillNotStarted, async () => {
          await openApplicationReview()

          const status = await ApplicationReview.getApplianceStatus(
            nameOf(partiallyReviewed[0])
          )
          expect(status).toBe(PARTIAL_STATUS)
        })
      }
    })

    describe('Step 3: Continue is blocked while an appliance is undecided', () => {
      labelSeverity('critical')

      it('Step 3: Continue shows "Review is not complete" and offers nothing to submit', async () => {
        await openApplicationReview()

        await verifyContinueBlocked()
      })

      it('Negative: refreshing the blocked page keeps it blocked', async () => {
        await browser.refresh()

        await IncompleteApplication.verifyPageLoaded()
        await IncompleteApplication.verifyFinalDecisionRequired()
      })

      it('Negative: browser back and forward keep the block and change no decision', async () => {
        await browser.back()
        await ApplicationReview.verifyPageLoaded(applicationReference)
        await verifyStatuses(decidedFirst)

        await browser.forward()
        await IncompleteApplication.verifyPageLoaded()
      })

      it('Negative: opening the finish-review page directly does not let an undecided review finish', async () => {
        await browser.url(`${applicationReviewUrl}${FINISH_PATH}`)

        await verifyNothingToSubmit()
        await openApplicationReview()
        await verifyStatuses(decidedFirst)
      })

      if (decidedLater.length > 1) {
        // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
        knownDefect(KNOWN_DEFECTS.blockedMessageSingular, async () => {
          await openApplicationReview()
          await ApplicationReview.continueToNextStep()

          const message = await IncompleteApplication.message.getText()
          expect(message).toMatch(BLOCKED_PLURAL_MESSAGE)
        })
      }

      it('Return to application review keeps every decision', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await IncompleteApplication.verifyReturnsToApplication(
          applicationReference
        )
        await verifyStatuses(decidedFirst)
      })

      it('Come back to this later keeps the decisions and the application stays In progress with the same reviewer', async () => {
        await ApplicationReview.comeBackLater()

        await Applications.verifyPageLoaded()
        await Applications.verifyApplicationInProgress(applicationReference)
        await Applications.verifyApplicationNotAwaitingReview(
          applicationReference
        )
        expect(await Applications.getReviewer(applicationReference)).toBe(
          reviewer
        )

        await Applications.continueReview(applicationReference)
        await ApplicationReview.verifyPageLoaded(applicationReference)
        await verifyStatuses(decidedFirst)
      })
    })

    describe('Step 4: final decision on the remaining appliances', () => {
      labelSeverity('critical')

      for (const [index, appliance] of decidedLater.entries()) {
        const decidedNow = [
          ...decidedFirst,
          ...decidedLater.slice(0, index + 1)
        ]
        const isLast = index === decidedLater.length - 1

        it(`Step 4: HETAS ${appliance.decision === 'accept' ? 'accepts' : 'rejects'} appliance ${index + 1} of ${decidedLater.length} left undecided`, async () => {
          await openApplicationReview()

          await decideAppliance({
            applicationReference,
            appliance,
            applianceName: nameOf(appliance)
          })

          await verifyStatuses(decidedNow)
        })

        if (!isLast) {
          it('Boundary: Continue stays blocked while another appliance is still undecided', async () => {
            await openApplicationReview()

            await verifyBlockedThenReturn()

            await verifyStatuses(decidedNow)
          })
        }
      }
    })

    describe('Step 5: Continue finishes the application review', () => {
      labelSeverity('critical')

      it('Step 5: Continue opens the finish-review page with each appliance in the right section', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await expect(browser).toHaveUrl(expect.stringContaining(FINISH_PATH))
        await verifyOutcomeFor(appliances, nameOf)
      })

      it('Boundary: returning from the finish-review page keeps every decision', async () => {
        await Outcome.returnToApplicationReview()

        await ApplicationReview.verifyPageLoaded(applicationReference)
        await verifyStatuses(appliances)
        await ApplicationReview.continueToNextStep()
        await Outcome.verifyPageLoaded()
        await expect(browser).not.toHaveUrl(
          expect.stringContaining(BLOCKED_PATH)
        )
      })

      it('HETAS submits for approval and the review completes', async () => {
        await Outcome.submitForApproval()

        await Complete.verifyPageLoaded(applicationReference)
      })
    })

    describe('Downstream records', () => {
      labelSeverity('critical')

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

      it('The application has left both the New and In progress lists', async () => {
        await verifyApplicationClosed(applicationReference)
      })
    })
  })
}
