// 时间和日期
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
        h = h < 10? '0'+h : h;
        m = m < 10? '0'+m : m; 
    document.querySelector('.time').innerHTML = h + ':' + m;
    document.querySelector('.date').innerHTML = year + "年" + month + "月" + date + "日 " + week[day];
}; 
now_time();
setInterval("now_time()",1000);

// 百度搜索
function go_search() {
    var content = document.querySelector('#content').value;
    if(content.length > 0) {
        baidu_url = 'https://www.baidu.com/s?wd=' + content;
        window.location.href = baidu_url;
    }
}
document.onkeydown = function (e) {
    var theEvent = window.event || e;
    var code = theEvent.keyCode || theEvent.which || theEvent.charCode;
    if(code == 13) {
        go_search();
    }
}