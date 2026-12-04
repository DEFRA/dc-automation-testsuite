import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import * as data from '../testData/appliance.amend.data.js'
import { KNOWN_DEFECTS } from '../testData/knownDefects.js'
import { knownDefect } from '../utils/knownDefect.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import {
  acceptReviewedAppliance,
  completeListingTask,
  passDocumentationReviews,
  reviewAndAcceptAppliance
} from '../reviewFlows/appliance.review.flow.js'
import {
  startReview,
  submitApplication
} from '../reviewFlows/appliance.application.flow.js'
import { verifyOutcomeFor } from '../reviewFlows/appliance.application.decision.flow.js'
import {
  amendField,
  openApplianceDetails,
  openChangeScreen,
  verifyAmendCancelled,
  verifyAmendRejected,
  verifyChangeLinks,
  verifyChangeScreenValue,
  verifySummary
} from '../reviewFlows/appliance.amend.flow.js'
import {
  reopenAppliance,
  resumeInFreshSession
} from '../reviewFlows/appliance.resume.flow.js'
import {
  findRecord,
  verifyPendingRecord,
  verifyRecordNotListed,
  verifyRecordSubpagesCarryName
} from '../reviewFlows/appliance.records.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import ApplianceDetails from '../page-objects/hetasAdmin/hetas.admin.checkApplianceDetails.page.js'
import Change from '../page-objects/hetasAdmin/hetas.admin.changeApplianceDetail.page.js'
import ErrorSummary from '../page-objects/hetasAdmin/errorSummary.component.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'
import Records from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecords.page.js'
import Record from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecordDetail.page.js'

const DATASET = 'amendApplianceApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const { FIELD_LABELS: LABELS } = data
const CHANGE_LINK_LABELS = [
  LABELS.modelName,
  LABELS.modelNumber,
  LABELS.applianceType,
  LABELS.variant,
  LABELS.nominalOutput,
  LABELS.multifuel
]

// Amended model names carry this so the records they produce can be found again.
// Datasets hold Yes/No for booleans, so the variant answer is turned back into one here.
const RUN_ID = Date.now().toString(36)
const resolveAmended = (amended) => ({
  ...amended,
  modelName: amended.modelName.replaceAll('{id}', RUN_ID),
  variant: {
    ...amended.variant,
    isVariant: amended.variant.isVariant === 'Yes'
  }
})

/**
 * EAFEA-376-E2E-008 - manufacturer appliance data is amended on the Check appliance details child
 * screens (EAFEA-391), the appliance is accepted and submitted, and the amended data is checked on
 * the appliance record (EAFEA-736) and its application details (EAFEA-740). The first appliance
 * has every field amended and the input rules checked; the second takes the boundary values; the
 * third is left untouched. Tests share one application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-008 Amend manufacturer appliance data and verify downstream record (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const roleOf = (role) =>
      appliances.find((appliance) => appliance.role === role)
    const first = roleOf('amend-all')
    const second = roleOf('amend-boundaries')
    const control = roleOf('control')
    const amendedFirst = resolveAmended(first.amended)
    const amendedSecond = resolveAmended(second.amended)

    let applicationReference
    let applicationReviewUrl
    let originalNames = new Map()
    let currentNames = new Map()

    const nameOf = (appliance) => currentNames.get(appliance.modelName)
    const originalNameOf = (appliance) => originalNames.get(appliance.modelName)
    const rename = (appliance, name) =>
      currentNames.set(appliance.modelName, name)
    const openApplicationReview = () => browser.url(applicationReviewUrl)

    const openAppliance = async (appliance) => {
      await openApplicationReview()
      await reopenAppliance(nameOf(appliance))
    }

    const openDetails = async (appliance) => {
      await openAppliance(appliance)
      await openApplianceDetails(nameOf(appliance))
    }

    // Amends one field of an appliance and keeps the tracked name in step when it is the model name
    const amend = async (appliance, fieldKey, value) => {
      rename(appliance, await amendField(nameOf(appliance), fieldKey, value))
    }

    // The summary rows an appliance shows once the given amendments are saved
    const summaryFor = (appliance, amended) => ({
      [LABELS.modelName]: nameOf(appliance),
      [LABELS.modelNumber]: amended.modelNumber,
      [LABELS.applianceType]: amended.applianceType,
      [LABELS.variant]: amended.variant.isVariant ? 'Yes' : 'No',
      ...(amended.variant.isVariant && {
        [LABELS.variantDetails]: amended.variant.details
      }),
      [LABELS.nominalOutput]: `${amended.nominalOutput} kW`
    })

    // The values the Check appliance details task is completed against once amended
    const submittedFrom = (amended) => ({
      modelNumber: amended.modelNumber,
      applianceType: amended.applianceType,
      nominalOutput: amended.nominalOutput
    })

    beforeEach(() => {
      allure.addFeature('HETAS admin - appliance certification')
      allure.addStory('EAFEA-376-E2E-008 Amend manufacturer data')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application carries the manufacturer data and the dashboard is available', async () => {
        expect(appliances.length).toBeGreaterThan(2)
        for (const appliance of appliances) {
          expect(appliance.modelName).toBeTruthy()
          expect(appliance.modelNumber).toBeTruthy()
          expect(appliance.applianceType).toBeTruthy()
          expect(appliance.nominalOutput).toBeTruthy()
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
        originalNames = started.applianceNames
        currentNames = new Map(started.applianceNames)
      })
    })

    describe('Step 2: the Change screens of the first appliance', () => {
      labelSeverity('critical')

      it('Check appliance details shows the manufacturer data with a Change link for every supported field', async () => {
        await openDetails(first)

        await verifySummary({
          [LABELS.modelName]: originalNameOf(first),
          [LABELS.modelNumber]: first.modelNumber,
          [LABELS.applianceType]: first.applianceType,
          [LABELS.variant]: 'No',
          [LABELS.nominalOutput]: `${first.nominalOutput} kW`
        })
        await verifyChangeLinks(CHANGE_LINK_LABELS)
      })

      // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
      knownDefect(KNOWN_DEFECTS.multifuelNotProvided, async () => {
        await openDetails(first)

        const answer = await ApplianceDetails.getApplianceDetail(
          LABELS.multifuel
        )
        expect(answer).toBe('Yes')
      })

      it('Each Change screen opens with the saved value pre-filled', async () => {
        await openDetails(first)

        await verifyChangeScreenValue(
          nameOf(first),
          'modelName',
          originalNameOf(first)
        )
        await verifyChangeScreenValue(
          nameOf(first),
          'modelNumber',
          first.modelNumber
        )
        await verifyChangeScreenValue(
          nameOf(first),
          'nominalOutput',
          first.nominalOutput
        )
        await verifyChangeScreenValue(nameOf(first), 'variant', {
          isVariant: false,
          details: ''
        })
      })

      knownDefect(KNOWN_DEFECTS.applianceTypeNotPreselected, async () => {
        await openDetails(first)
        await openChangeScreen('applianceType')

        expect(await Change.getSelectedApplianceType()).not.toBeNull()
      })

      for (const {
        field,
        description,
        value,
        message
      } of data.validationCases) {
        it(`Negative: ${description} is rejected and the saved value is kept`, async () => {
          await openDetails(first)

          await verifyAmendRejected(nameOf(first), field, value, message)
        })
      }

      it('Negative: Cancel discards what was entered on every Change screen', async () => {
        await openDetails(first)

        const cancelled = [
          ['modelName', 'Cancelled name'],
          ['modelNumber', 'X-0'],
          ['applianceType', 'Cooker'],
          ['variant', { isVariant: true, details: 'Cancelled details' }],
          ['nominalOutput', '77'],
          ['multifuel', 'Yes']
        ]
        for (const [fieldKey, value] of cancelled) {
          await verifyAmendCancelled(nameOf(first), fieldKey, value)
        }
      })

      knownDefect(KNOWN_DEFECTS.variantDetailsPlural, async () => {
        await openDetails(first)

        await verifyAmendRejected(
          nameOf(first),
          'variant',
          {
            isVariant: true,
            details: data.characters(data.VARIANT_DETAILS_LIMIT + 1)
          },
          data.messages.variantDetailsTooLongExact
        )
      })

      knownDefect(KNOWN_DEFECTS.modelNumberOptionalButRequired, async () => {
        await openDetails(first)
        await openChangeScreen('modelNumber')
        await Change.enterModelNumber('')
        await Change.save()

        await ApplianceDetails.verifyPageLoaded(nameOf(first))
      })

      knownDefect(KNOWN_DEFECTS.negativeNominalOutputAccepted, async () => {
        await openDetails(first)
        await openChangeScreen('nominalOutput')
        await Change.enterNominalOutput('-1')
        await Change.save()

        await expect(ErrorSummary.summary).toBeDisplayed()
      })
    })

    describe('Step 2: amend every supported field of the first appliance and save', () => {
      labelSeverity('critical')

      it('Step 2: HETAS amends the model name, model number, type, variant and nominal output and the summary shows each', async () => {
        await openDetails(first)

        await amend(first, 'modelName', amendedFirst.modelName)
        await amend(first, 'modelNumber', amendedFirst.modelNumber)
        await amend(first, 'applianceType', amendedFirst.applianceType)
        await amend(first, 'variant', amendedFirst.variant)
        await amend(first, 'nominalOutput', amendedFirst.nominalOutput)

        await verifySummary(summaryFor(first, amendedFirst))
      })

      knownDefect(KNOWN_DEFECTS.multifuelChangeNotSaved, async () => {
        await openDetails(first)

        await amendField(nameOf(first), 'multifuel', 'No')
      })

      it('Amended values persist when Check appliance details and each Change screen is reopened', async () => {
        await openDetails(first)

        await verifySummary(summaryFor(first, amendedFirst))
        await verifyChangeScreenValue(
          nameOf(first),
          'modelName',
          amendedFirst.modelName
        )
        await verifyChangeScreenValue(
          nameOf(first),
          'modelNumber',
          amendedFirst.modelNumber
        )
        await verifyChangeScreenValue(
          nameOf(first),
          'nominalOutput',
          amendedFirst.nominalOutput
        )
        await verifyChangeScreenValue(
          nameOf(first),
          'variant',
          amendedFirst.variant
        )
      })

      it('Amended values survive a new browser session', async () => {
        await resumeInFreshSession(applicationReference)

        await openDetails(first)

        await verifySummary(summaryFor(first, amendedFirst))
      })
    })

    describe('Step 2: boundary values on the second appliance', () => {
      labelSeverity('normal')

      beforeEach(async () => {
        await openDetails(second)
      })

      for (const [description, value] of data.boundaryCases.modelName) {
        it(`accepts a model name of ${description}`, async () => {
          await amend(second, 'modelName', value)
        })
      }

      for (const [description, value] of data.boundaryCases.modelNumber) {
        it(`accepts a model number of ${description}`, async () => {
          await amend(second, 'modelNumber', value)
        })
      }

      for (const [description, value] of data.boundaryCases.nominalOutput) {
        it(`accepts a nominal output of ${description}`, async () => {
          await amend(second, 'nominalOutput', value)
        })
      }

      for (const type of data.boundaryCases.applianceType) {
        it(`accepts the appliance type ${type}`, async () => {
          await amend(second, 'applianceType', type)
        })
      }

      for (const [description, details] of data.boundaryCases.variantDetails) {
        it(`accepts variant details of ${description}`, async () => {
          await amend(second, 'variant', { isVariant: true, details })
        })
      }

      it('Variant answer of No removes the variant details', async () => {
        await amend(second, 'variant', { isVariant: false })

        await expect(
          $(`//dt[normalize-space(text())="${LABELS.variantDetails}"]`)
        ).not.toExist()
      })

      it('HETAS settles the second appliance on its final values', async () => {
        await amend(second, 'modelName', amendedSecond.modelName)
        await amend(second, 'modelNumber', amendedSecond.modelNumber)
        await amend(second, 'applianceType', amendedSecond.applianceType)
        await amend(second, 'variant', amendedSecond.variant)
        await amend(second, 'nominalOutput', amendedSecond.nominalOutput)

        await verifySummary(summaryFor(second, amendedSecond))
      })
    })

    describe('Step 3: complete the other tasks, accept and submit', () => {
      labelSeverity('critical')

      it('The application review lists the amended names and not the manufacturer names', async () => {
        await openApplicationReview()

        const listed = await ApplicationReview.getApplianceNames()
        for (const appliance of [first, second]) {
          expect(listed).toContain(nameOf(appliance))
          expect(listed).not.toContain(originalNameOf(appliance))
        }
        expect(listed).toContain(nameOf(control))
      })

      for (const [appliance, amended] of [
        [first, amendedFirst],
        [second, amendedSecond]
      ]) {
        it(`HETAS completes every other task and accepts the amended appliance (${appliance.role})`, async () => {
          await openAppliance(appliance)
          const name = nameOf(appliance)

          await passDocumentationReviews(name)
          await completeListingTask(
            name,
            'applianceDetails',
            submittedFrom(amended)
          )
          await completeListingTask(name, 'permittedFuels', appliance)
          await completeListingTask(name, 'additionalConditions', appliance)

          await acceptReviewedAppliance({
            applicationReference,
            applianceName: name
          })
        })
      }

      it('HETAS accepts the untouched appliance', async () => {
        await openApplicationReview()

        await reviewAndAcceptAppliance({
          applicationReference,
          applianceName: nameOf(control),
          submitted: control
        })
      })

      it('Continue lists every appliance under its current name and HETAS submits for approval', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await verifyOutcomeFor(appliances, nameOf)
        await Outcome.submitForApproval()
        await Complete.verifyPageLoaded(applicationReference)
      })
    })

    describe('Steps 4 and 5: the appliance records', () => {
      labelSeverity('critical')

      it('Each appliance has one Pending record under its current name', async () => {
        for (const appliance of appliances) {
          await verifyPendingRecord({
            modelName: nameOf(appliance),
            applianceName: nameOf(appliance),
            applicationReference
          })
        }
      })

      it('Negative: the manufacturer names of the amended appliances are no longer listed', async () => {
        for (const appliance of [first, second]) {
          await verifyRecordNotListed(originalNameOf(appliance))
        }
      })

      it("Each record's Test results and Instruction manual pages carry the current name", async () => {
        for (const appliance of appliances) {
          await verifyRecordSubpagesCarryName(
            nameOf(appliance),
            nameOf(appliance)
          )
        }
      })

      // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
      knownDefect(KNOWN_DEFECTS.applianceRecordDetailsError, async () => {
        await findRecord(nameOf(first))
        await Records.viewByName(nameOf(first))

        await Record.verifyDetailPageOpens('Appliance details', {
          path: '/appliance-details',
          heading: 'Appliance details'
        })
      })

      knownDefect(KNOWN_DEFECTS.applicationRecordDetailsError, async () => {
        await findRecord(nameOf(first))
        await Records.viewByName(nameOf(first))

        const label = `Application ${applicationReference} details`
        await Record.verifyDetailPageOpens(label, {
          path: '/application-details',
          heading: label
        })
      })
    })
  })
}
