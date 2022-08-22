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
        h = h < 10? '0'+h : h;
        m = m < 10? '0'+m : m; 
        s = s < 10? '0'+s : s; 
    document.querySelector('.time').innerHTML = h + ':' + m;
    document.querySelector('.date').innerHTML = year + "年" + month + "月" + date + "日 " + week[day];
}; 
now_time();
setInterval("now_time()",1000);

// BingApi
function readTextFile(file, callback) {
    var rawFile = new XMLHttpRequest();
    rawFile.overrideMimeType("application/json");
    rawFile.open("GET", file, true);
    rawFile.onreadystatechange = function() {
        if (rawFile.readyState === 4 && rawFile.status == "200") {
            callback(rawFile.responseText);
        }
    }
    rawFile.send(null);
}
readTextFile("https://bing.biturl.top/", function(text){
    var data = JSON.parse(text);
    document.querySelector('#content').setAttribute('placeholder',data.copyright);
});

// search
function go_search() {
    readTextFile("https://bing.biturl.top/", function(text){
        var data = JSON.parse(text);
        var content = document.querySelector('#content').value;
        if(content.length > 0) {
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
    if(code == 13) {
        go_search();
    }
}