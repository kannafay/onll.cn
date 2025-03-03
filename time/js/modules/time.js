class Time {
  constructor() {
    this.api = 'https://timeapi.io/api/time/current/zone?timeZone=utc'
    this.timezone = moment.tz.guess()
    this.data = {}
  }

  fetchTime = async () => {
    try {
      const res = await fetch(this.api)
      if (res.status == 200) {
        return await res.json()
      } else {
        return { error: res.statusText }
      }
    } catch (error) {
      return { error: error.message }
    }
  }

  async setTime() {
    const res = await this.fetchTime()
    if (!res.error) {
      this.data = {
        wait: 1000 - res.milliSeconds,
        date: res.dateTime + 'Z',
        timestamp: moment(res.dateTime).valueOf(),
      }
    }
  }

  getTime(obj, callback) {
    let el = obj?.el ? document.querySelector(obj.el) : null
    let timezone = obj?.timezone || this.timezone
    let fix = obj?.fix || false
    let nosecond = obj?.nosecond || false

    if (this.data.date) {
      let data = this.data
      let wait = data.wait
      let date = moment(data.date)
      let timestamp = date.valueOf()
      let time, datetime, weekday, week, utc

      const getName = (name) => date.format(name)
      const updateTime = () => {
        date = moment(timestamp).tz(timezone)
        time = nosecond ? getName('HH:mm') : getName('HH:mm:ss')
        datetime = getName('ll')
        weekday = getName('dddd')
        week = date.week()
        utc = getName('Z')
        if (el) {
          el.textContent = time
        }
        timestamp += 1000

        // 调用回调函数并返回每次更新的时间数据
        if (callback && typeof callback === 'function') {
          callback({ time, datetime, weekday, week, utc, timezone })
        }
      }

      // 首次更新时间
      updateTime()

      if (el && fix) {
        let font_width, window_width, margin_left
        const textHorizon = (el) => {
          font_width = el.offsetWidth
          window_width = window.innerWidth
          margin_left = (window_width - font_width) / 2
          el.style.marginLeft = margin_left + 'px'
        }
        textHorizon(el)
        window.addEventListener('resize', () => textHorizon(el))
      }

      // 延时并开始定时更新时间
      setTimeout(() => {
        updateTime()
        setInterval(() => {
          updateTime()
        }, 1000)
      }, wait)
    }
  }
}

export default Time