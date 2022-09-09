<?php
  header("Content-Type: text/html;charset=utf-8");
    header('Access-Control-Allow-Origin:*');

$str=file_get_contents('https://cn.bing.com/HPImageArchive.aspx?idx=0&n=1&mkt=zh-CN');
if (preg_match("/<url>(.+?)<\/url>/", $str, $matches)) {
    $imgurl='https://cn.bing.com'.$matches[1];
    echo $imgurl;
    // header("Location: $imgurl");
}
