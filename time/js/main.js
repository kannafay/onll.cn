import Time from './modules/time.js'
import I18n from './i18n/i18n.js'

// 设置时区
const params = new URLSearchParams(window.location.search)
let now_timezone
let tz_name = params.get('tz')
if (moment.tz.names().includes(tz_name)) {
  now_timezone = tz_name
} else {
  now_timezone = moment.tz.guess()
}
moment.locale('zh-cn')

// 实例化时间类和国际化类
const time = new Time()
const i18n = new I18n()

// 调用时间类
const date = document.getElementById('date')
const weekday = document.getElementById('weekday')
const week = document.getElementById('week')
const utc = document.getElementById('utc')
const tz = document.getElementById('tz')
const timezone = document.getElementById('timezone')

time.setTime().then(() => {
  // 设置本地时区时间并显示到页面，同时传递回调函数
  time.getTime({
    el: '#clock',
    timezone: now_timezone,
    fix: true,
  }, (updatedTime) => {
    // console.log(updatedTime)
    date.textContent = updatedTime.datetime
    weekday.textContent = updatedTime.weekday
    week.textContent = `第${updatedTime.week}周`
    utc.textContent = `(UTC${updatedTime.utc})`
    tz.textContent = updatedTime.timezone
    timezone.textContent = i18n.tz(updatedTime.timezone.split('/').slice(1))
  })

  logTime(obj)
})

// 设置其他时区时间并控制台输出
let obj = {
  Los_Angeles: 'America/Los_Angeles',
  New_York: 'America/New_York',
  London: 'Europe/London',
  Paris: 'Europe/Paris',
  Shanghai: 'Asia/Shanghai',
  Tokyo: 'Asia/Tokyo',
}
function logTime(obj) {
  let html = ''
  for(let key in obj) {
    html += `
    <li ${now_timezone == obj[key] ? 'class="active"' : ''}>
      <a href="./?tz=${obj[key]}">
        <div class="tz">${i18n.tz(key)}</div>
        <p id="${key}"></p>
      </a>
    </li>`
    document.querySelector('.other-timezone ul').innerHTML = html
    time.getTime({
      timezone: obj[key],
      nosecond: true,
    }, (updatedTime) => {
      document.getElementById(key).textContent = updatedTime.time
    })
  }
}