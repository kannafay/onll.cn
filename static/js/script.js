// datetime
function now_time() {
  var nowdate = new Date();
  var year = nowdate.getFullYear(),
    month = nowdate.getMonth() + 1,
    date = nowdate.getDate(),
    day = nowdate.getDay(),
    week = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
    h = nowdate.getHours(),
    m = nowdate.getMinutes(),
    s = nowdate.getSeconds();
  h = h < 10 ? '0' + h : h;
  m = m < 10 ? '0' + m : m;
  s = s < 10 ? '0' + s : s;
  document.querySelector('.time').innerHTML = h + ':' + m;
  document.querySelector('.date').innerHTML = year + "年" + month + "月" + date + "日 " + week[day];
};
now_time();
setInterval("now_time()", 1000);

// BingApi
function readTextFile(file, callback) {
  var rawFile = new XMLHttpRequest();
  rawFile.overrideMimeType("application/json");
  rawFile.open("GET", file, true);
  rawFile.onreadystatechange = function () {
    if (rawFile.readyState === 4 && rawFile.status == "200") {
      callback(rawFile.responseText);
    }
  }
  rawFile.send(null);
}

// 背景图描述词
function get_txt() {
  readTextFile("https://bing.biturl.top/", function (text) {
    var data = JSON.parse(text);
    document.querySelector('#content').setAttribute('placeholder', data.copyright);
    localStorage.bg_txt = data.copyright;
  });
}

// 背景图
if (!localStorage.bgImg || !localStorage.bgName) {
  //初始化
  let time = new Date;
  let nian = time.getFullYear();
  let Month = time.getMonth() + 1;
  let Day = time.getDate();
  localStorage.bgName = nian + '' + Month + Day;
  getBase64('https://www.onll.cn/bing.php');
} else {
  let time = new Date;
  let nian = time.getFullYear();
  let Month = time.getMonth() + 1;
  let Day = time.getDate();
  let wch_god = nian + '' + Month + Day;
  if (localStorage.bgName != wch_god) {
    localStorage.bgName = wch_god;
    get_txt();
    getBase64('https://www.onll.cn/bing.php');
  }
}

// 文字
if (!localStorage.bg_txt) {
  get_txt();
} else {
  let time = new Date;
  let nian = time.getFullYear();
  let Month = time.getMonth() + 1;
  let Day = time.getDate();
  let wch_god = nian + '' + Month + Day;
  if (localStorage.bgName != wch_god) {
    get_txt();
  }
}

// 下载图片，并缓存
function getBase64(imgUrl) {
  window.URL = window.URL || window.webkitURL;
  var xhr = new XMLHttpRequest();
  xhr.open("get", imgUrl, true);
  xhr.responseType = "blob";
  xhr.onload = function () {
    if (this.status == 200) {
      var blob = this.response;
      let oFileReader = new FileReader();
      oFileReader.onloadend = function (e) {
        localStorage.bgImg = e.target.result;
        let tag = document.querySelector('.bgi img');
        tag.setAttribute('src', localStorage.bgImg);
        tag.style.opacity = 1;
      }
      oFileReader.readAsDataURL(blob);
    }
  }
  xhr.send();
}

// search
function go_search() {
  readTextFile("https://bing.biturl.top/", function (text) {
    var data = JSON.parse(text);
    var content = document.querySelector('#content').value;
    if (content.length > 0) {
      url = 'https://cn.bing.com/search?q=' + content;
      window.location.href = url;
    } else {
      window.location.href = data.copyright_link;
    }
  });
}

document.onkeydown = function (e) {
  var theEvent = window.event || e;
  var code = theEvent.keyCode || theEvent.which || theEvent.charCode;
  if (code == 13) {
    go_search();
  }
}

