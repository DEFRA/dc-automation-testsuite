/**
 * The Change screens reached from "Check appliance details" - one screen per manufacturer field
 * (e.g. /review-appliance/{id}/model-name). Each shows its question, a "Save changes" button and
 * a Cancel link; the controls here cover every supported field.
 */
class ChangeApplianceDetailPage {
  //
  // ===== SELECTORS =====
  //

  get modelNameInput() {
    return $('#model-name')
  }

  get modelNumberInput() {
    return $('#model-number')
  }

  get nominalOutputInput() {
    return $('#nominal-output')
  }

  get applianceTypeRadios() {
    return $$('input[name="applianceType"]')
  }

  get variantYesRadio() {
    return $('#isVariant')
  }

  get variantNoRadio() {
    return $('#isVariant-2')
  }

  // Only revealed once "Yes" is chosen - a GOV.UK conditional reveal
  get variantDetailsInput() {
    return $('#variant-details')
  }

  get multifuelYesRadio() {
    return $('#multifuelAppliance')
  }

  get multifuelNoRadio() {
    return $('#multifuelAppliance-2')
  }

  get saveButton() {
    return $('button=Save changes')
  }

  get cancelLink() {
    return $('a=Cancel')
  }

  // Radio ids are slugs of their label, so the option is found by its visible label instead
  applianceTypeRadio(label) {
    return $(
      `//input[@type="radio"][@name="applianceType"][following-sibling::label[normalize-space(.)="${label}"]]`
    )
  }

  //
  // ===== ACTIONS =====
  //

  async enterModelName(value) {
    await this.modelNameInput.setValue(value)
  }

  async getModelName() {
    return this.modelNameInput.getValue()
  }

  async enterModelNumber(value) {
    await this.modelNumberInput.setValue(value)
  }

  async getModelNumber() {
    return this.modelNumberInput.getValue()
  }

  async enterNominalOutput(value) {
    await this.nominalOutputInput.setValue(value)
  }

  async getNominalOutput() {
    return this.nominalOutputInput.getValue()
  }

  async selectApplianceType(label) {
    await this.applianceTypeRadio(label).click()
  }

  // The visible label of the checked type, or null when none is checked
  async getSelectedApplianceType() {
    for (const radio of Array.from(await this.applianceTypeRadios)) {
      if (await radio.isSelected()) {
        const id = await radio.getAttribute('id')
        return (await $(`label[for="${id}"]`).getText()).trim()
      }
    }
    return null
  }

  async answerVariant({ isVariant, details }) {
    if (!isVariant) {
      await this.variantNoRadio.click()
      return
    }

    await this.variantYesRadio.click()
    await this.variantDetailsInput.setValue(details)
  }

  async getVariantAnswer() {
    const isVariant = await this.variantYesRadio.isSelected()
    return {
      isVariant,
      details: isVariant ? await this.variantDetailsInput.getValue() : ''
    }
  }

  async selectMultifuel(answer) {
    const radio =
      answer === 'Yes' ? this.multifuelYesRadio : this.multifuelNoRadio
    await radio.click()
  }

  // 'Yes', 'No', or null while neither is selected
  async getMultifuelAnswer() {
    if (await this.multifuelYesRadio.isSelected()) {
      return 'Yes'
    }
    return (await this.multifuelNoRadio.isSelected()) ? 'No' : null
  }

  async save() {
    await this.saveButton.click()
  }

  async cancel() {
    await this.cancelLink.click()
  }

  //
  // ===== ASSERTIONS =====
  //

  // The question is a field label rather than a heading, so it is matched within the page content
  async verifyQuestionShown(question) {
    await expect($('main')).toHaveText(question, { containing: true })
  }
}

export default new ChangeApplianceDetailPage()
