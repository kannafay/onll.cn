import {site_word, tzs} from './zh.js'

class I18n {
  constructor() {
    this.site_word = site_word
    this.tzs = tzs
  }

  site(key) {
    return this.site_word[key]
  }

  tz(key) {
    return this.tzs[key]
  }
}

export default I18n