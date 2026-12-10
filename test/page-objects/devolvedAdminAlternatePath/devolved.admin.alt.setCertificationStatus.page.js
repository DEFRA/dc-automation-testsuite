/**
 * Devolved admin alternate path - approval status for one country. Reached from the appliance
 * record detail page's "Change" link; the same template is reused per country
 * (England/Scotland/Wales/Northern Ireland) and per appliance. A country still Awaiting decision
 * gets "Set approval status" with Certified/Uncertified radios; a decided one gets "Change
 * approval status" asking Yes/No whether to switch to the other status.
 */
class DevolvedAdminAltSetCertificationStatusPage {
  //
  // ===== SELECTORS =====
  //

  get pageHeading() {
    return $('h1')
  }

  get currentStatusText() {
    return $('//h1/following-sibling::p[1]')
  }

  // Radio "value" is stable across countries/appliances; the "name" attribute is not
  get certifiedRadio() {
    return $('input[type="radio"][value="certified"]')
  }

  get uncertifiedRadio() {
    return $('input[type="radio"][value="uncertified"]')
  }

  // Decided countries are asked whether to switch to the other status
  get yesRadio() {
    return $('input[type="radio"][value="yes"]')
  }

  get noRadio() {
    return $('input[type="radio"][value="no"]')
  }

  get errorLinks() {
    return $$('.govuk-error-summary__list a')
  }

  get confirmButton() {
    return $('button[type="submit"]')
  }

  get cancelLink() {
    return $('//a[normalize-space(text())="Cancel"]')
  }

  //
  // ===== ACTIONS =====
  //

  // The "Certified" label's for attribute doesn't match its radio's id, so the input is selected directly
  async selectCertified() {
    await this.certifiedRadio.click()
  }

  async selectUncertified() {
    await this.uncertifiedRadio.click()
  }

  async answerYes() {
    await this.yesRadio.click()
  }

  async answerNo() {
    await this.noRadio.click()
  }

  async confirm() {
    await this.confirmButton.click()
  }

  async cancel() {
    await this.cancelLink.click()
  }

  async getCurrentStatusText() {
    return (await this.currentStatusText.getText()).trim()
  }

  //
  // ===== ASSERTIONS =====
  //

  // A country Awaiting decision is "Set"; once decided it is "Change"
  async verifyPageLoaded(
    country,
    applianceName,
    currentStatus = 'Awaiting decision'
  ) {
    const verb = currentStatus === 'Awaiting decision' ? 'Set' : 'Change'
    await expect(this.pageHeading).toHaveText(
      `${verb} approval status in ${country} for ${applianceName}`
    )
  }

  // The Yes/No question names the status the country would switch to
  async verifyChangeQuestion(country, newStatus) {
    await expect($('main')).toHaveText(
      `change the approval status for this appliance to ${newStatus.toLowerCase()} in ${country}?`,
      { containing: true }
    )
  }

  async verifyErrorShown(message) {
    const links = Array.from(await this.errorLinks)
    const texts = await Promise.all(
      links.map(async (link) => (await link.getText()).trim())
    )
    expect(texts).toEqual([message])
  }

  async verifyCurrentStatus(expectedStatus) {
    await expect(this.currentStatusText).toHaveText(
      `Current status: ${expectedStatus}`
    )
  }
}

export default new DevolvedAdminAltSetCertificationStatusPage()
