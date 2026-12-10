import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import { FIELD_LABELS as LABELS } from '../testData/appliance.amend.data.js'
import * as data from '../testData/appliance.cancel.data.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import {
  COMPLETE_STATUSES,
  acceptReviewedAppliance,
  completeListingTask,
  passDocumentationReviews,
  reviewAndAcceptAppliance,
  verifyTaskStatuses
} from '../reviewFlows/appliance.review.flow.js'
import {
  startReview,
  submitApplication
} from '../reviewFlows/appliance.application.flow.js'
import { verifyOutcomeFor } from '../reviewFlows/appliance.application.decision.flow.js'
import {
  openApplianceDetails,
  readChangeScreens,
  readSummary,
  verifyAmendCancelled,
  verifyChangeLinks
} from '../reviewFlows/appliance.amend.flow.js'
import {
  cancelAdditionalConditionsEdit,
  cancelApplianceDetailsTask,
  cancelPermittedFuelsEdit,
  readAdditionalConditions,
  readPermittedFuels
} from '../reviewFlows/appliance.cancel.flow.js'
import {
  reopenAppliance,
  resumeInFreshSession
} from '../reviewFlows/appliance.resume.flow.js'
import {
  verifyPendingRecord,
  verifyRecordNotListed
} from '../reviewFlows/appliance.records.flow.js'
import { applianceReviewDefaults as review } from '../testData/appliance.review.defaults.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'

const DATASET = 'cancelChangesApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

// The summary rows that have a Change screen
const SUMMARY_LABELS = [
  LABELS.modelName,
  LABELS.modelNumber,
  LABELS.applianceType,
  LABELS.variant,
  LABELS.nominalOutput,
  LABELS.multifuel
]

// Discarded values carry this so a leak into the application or its records can be searched for
const RUN_ID = Date.now().toString(36)

/**
 * EAFEA-376-E2E-009 - Cancel discards what was entered on every Check appliance details Change
 * screen (EAFEA-391) and on the Check permitted fuels and Enter additional conditions tasks. The
 * first appliance has its listing tasks untouched, the second has them completed. Input is valid,
 * boundary and invalid, since Cancel must neither validate nor save it. Every screen is then
 * reopened, in the same and in a new browser session, and the appliances are accepted and
 * submitted to show no cancelled value reached the application or its records. Tests share one
 * application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-009 Cancel amendments to appliance details and public listing tasks (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const roleOf = (role) =>
      appliances.find((appliance) => appliance.role === role)
    const notStarted = roleOf('listing-not-started')
    const completed = roleOf('listing-completed')

    let applicationReference
    let applicationReviewUrl
    let names = new Map()
    // What each appliance showed before anything was cancelled, by appliance
    const stored = new Map()

    const nameOf = (appliance) => names.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)
    const isVariant = (appliance) =>
      appliance.variantOfCertifiedAppliance === 'Yes'

    // Nothing is reviewed on the first appliance; the second has every task done
    const statusesOf = (appliance) =>
      appliance === completed ? COMPLETE_STATUSES : {}

    const openAppliance = async (appliance) => {
      await openApplicationReview()
      await reopenAppliance(nameOf(appliance))
    }

    const openDetails = async (appliance) => {
      await openAppliance(appliance)
      await openApplianceDetails(nameOf(appliance))
    }

    // Reads every value a cancelled edit could have changed, ending on the appliance review
    const readStored = async (appliance) => {
      const name = nameOf(appliance)
      await openDetails(appliance)
      const summary = await readSummary(SUMMARY_LABELS)
      const screens = await readChangeScreens(name)
      await openAppliance(appliance)
      return {
        summary,
        screens,
        permittedFuels: await readPermittedFuels(name),
        additionalConditions: await readAdditionalConditions(name)
      }
    }

    // Every screen shows what was stored and none shows a value that was cancelled
    const verifyStoredValuesKept = async (appliance) => {
      const expected = stored.get(appliance)
      const actual = await readStored(appliance)

      expect(actual).toEqual(expected)
      const discarded = data.discardedValues(appliance, RUN_ID)
      for (const [fieldKey, value] of Object.entries(discarded)) {
        expect(actual.screens[fieldKey]).not.toEqual(value)
      }
      await verifyTaskStatuses(statusesOf(appliance))
    }

    beforeEach(() => {
      allure.addFeature('HETAS admin - appliance certification')
      allure.addStory('EAFEA-376-E2E-009 Cancel amendments')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application carries both scenarios and the dashboard is available', async () => {
        expect(notStarted).toBeDefined()
        expect(completed).toBeDefined()
        expect(isVariant(notStarted)).toBe(false)
        expect(isVariant(completed)).toBe(true)

        await Dashboard.open()
        await Dashboard.verifyPageLoaded()
      })

      it('Precondition: the manufacturer submits the application and it appears as New with both appliances', async () => {
        applicationReference = await submitApplication(application)
      })

      it('Precondition: HETAS starts the review and both appliances are Not started', async () => {
        const started = await startReview(applicationReference, application)
        applicationReviewUrl = started.applicationReviewUrl
        names = started.applianceNames
      })

      it('Precondition: HETAS passes the evidence of the second appliance and completes its listing tasks', async () => {
        await openAppliance(completed)
        const name = nameOf(completed)

        await passDocumentationReviews(name)
        await completeListingTask(name, 'applianceDetails', completed)
        await completeListingTask(name, 'permittedFuels', completed)
        await completeListingTask(name, 'additionalConditions', completed)

        await verifyTaskStatuses(COMPLETE_STATUSES)
      })

      for (const appliance of [notStarted, completed]) {
        it(`Precondition: every editable field of the ${appliance.role} appliance has a stored value`, async () => {
          await openDetails(appliance)
          await verifyChangeLinks(SUMMARY_LABELS)

          const values = await readStored(appliance)
          stored.set(appliance, values)

          const { summary, screens } = values
          expect(summary[LABELS.modelName]).toBe(nameOf(appliance))
          expect(summary[LABELS.modelNumber]).toBe(appliance.modelNumber)
          expect(summary[LABELS.applianceType]).toBe(appliance.applianceType)
          expect(summary[LABELS.variant]).toBe(
            isVariant(appliance) ? 'Yes' : 'No'
          )
          expect(summary[LABELS.nominalOutput]).toBe(
            `${appliance.nominalOutput} kW`
          )
          expect(screens.modelName).toBe(nameOf(appliance))
          expect(screens.modelNumber).toBe(appliance.modelNumber)
          expect(screens.nominalOutput).toBe(appliance.nominalOutput)
          expect(screens.variant.isVariant).toBe(isVariant(appliance))
          expect(values.permittedFuels.fuels).not.toBe('')
        })
      }

      it('Precondition: the stored listing entries match the state of each appliance', async () => {
        expect(stored.get(completed).permittedFuels.burnsWood).toBe('Yes')
        expect(stored.get(completed).additionalConditions).toBe(
          review.additionalConditions
        )
        expect(stored.get(notStarted).additionalConditions).toBe('')
      })
    })

    for (const [state, appliance] of [
      ['listing tasks not started', notStarted],
      ['listing tasks completed', completed]
    ]) {
      describe(`Step 2: cancel on the Change screens (${state})`, () => {
        labelSeverity('critical')

        beforeEach(async () => {
          await openDetails(appliance)
        })

        it('Entering a different value on every Change screen and selecting Cancel keeps every saved value', async () => {
          const discarded = data.discardedValues(appliance, RUN_ID)

          for (const [fieldKey, value] of Object.entries(discarded)) {
            await verifyAmendCancelled(nameOf(appliance), fieldKey, value)
          }
          expect(await readSummary(SUMMARY_LABELS)).toEqual(
            stored.get(appliance).summary
          )
        })

        for (const {
          field,
          description,
          value
        } of data.changeScreenCancelCases) {
          it(`Cancel discards ${description}`, async () => {
            await verifyAmendCancelled(nameOf(appliance), field, value)
          })
        }
      })
    }

    for (const [state, appliance] of [
      ['listing tasks not started', notStarted],
      ['listing tasks completed', completed]
    ]) {
      describe(`Step 3: cancel permitted fuels and additional conditions (${state})`, () => {
        labelSeverity('critical')

        beforeEach(async () => {
          await openAppliance(appliance)
        })

        for (const {
          description,
          edit,
          rejectedWith
        } of data.permittedFuelsCancelCases) {
          it(`Cancel discards ${description}`, async () => {
            const name = nameOf(appliance)

            await cancelPermittedFuelsEdit(name, edit, rejectedWith)

            await verifyTaskStatuses(statusesOf(appliance))
            expect(await readPermittedFuels(name)).toEqual(
              stored.get(appliance).permittedFuels
            )
          })
        }

        for (const {
          description,
          text,
          rejectedWith
        } of data.additionalConditionsCancelCases) {
          it(`Cancel discards ${description}`, async () => {
            const name = nameOf(appliance)

            await cancelAdditionalConditionsEdit(name, text, rejectedWith)

            await verifyTaskStatuses(statusesOf(appliance))
            expect(await readAdditionalConditions(name)).toEqual(
              stored.get(appliance).additionalConditions
            )
          })
        }

        it('Cancel on Check appliance details leaves the task as it was', async () => {
          await cancelApplianceDetailsTask(nameOf(appliance))

          await verifyTaskStatuses(statusesOf(appliance))
        })
      })
    }

    describe('Step 4: reopen every cancelled screen', () => {
      labelSeverity('critical')

      for (const [state, appliance] of [
        ['listing tasks not started', notStarted],
        ['listing tasks completed', completed]
      ]) {
        it(`Every screen shows the stored values and no cancelled value (${state})`, async () => {
          await verifyStoredValuesKept(appliance)
        })
      }

      it('The application review lists the manufacturer names and not the cancelled model name', async () => {
        await openApplicationReview()

        const listed = await ApplicationReview.getApplianceNames()
        for (const appliance of [notStarted, completed]) {
          expect(listed).toContain(nameOf(appliance))
          expect(listed).not.toContain(
            data.discardedValues(appliance, RUN_ID).modelName
          )
        }
      })

      it('A new browser session still shows the stored values and no cancelled value', async () => {
        await resumeInFreshSession(applicationReference)

        for (const appliance of [notStarted, completed]) {
          await verifyStoredValuesKept(appliance)
        }
      })
    })

    describe('Step 5: accept both appliances and verify nothing cancelled reached the records', () => {
      labelSeverity('critical')

      it('HETAS completes the first appliance against its submitted values and accepts it', async () => {
        await openApplicationReview()

        await reviewAndAcceptAppliance({
          applicationReference,
          applianceName: nameOf(notStarted),
          submitted: notStarted
        })
      })

      it('HETAS accepts the second appliance, whose tasks are still all done', async () => {
        await openAppliance(completed)

        await acceptReviewedAppliance({
          applicationReference,
          applianceName: nameOf(completed)
        })
      })

      it('Continue lists both appliances under their manufacturer names and HETAS submits for approval', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await verifyOutcomeFor(appliances, nameOf)
        await Outcome.submitForApproval()
        await Complete.verifyPageLoaded(applicationReference)
      })

      it('Each appliance has one Pending record under its manufacturer name with every country Awaiting decision', async () => {
        for (const appliance of appliances) {
          await verifyPendingRecord({
            modelName: nameOf(appliance),
            applianceName: nameOf(appliance),
            applicationReference
          })
        }
      })

      it('Negative: no record exists under a cancelled model name', async () => {
        await verifyRecordNotListed(
          data.discardedValues(notStarted, RUN_ID).modelName
        )
      })
    })
  })
}
