<?php
  header("Content-Type: text/html;charset=utf-8");
  header('Access-Control-Allow-Origin:*');

  $str=file_get_contents('https://cn.bing.com/HPImageArchive.aspx?idx=0&n=1&mkt=zh-CN');
  if (preg_match("/<url>(.+?)<\/url>/", $str, $matches)) {
    $url = 'https://cn.bing.com'.$matches[1];
  }
  if (preg_match("/<copyright>(.+?)<\/copyright>/", $str, $matches)) {
    $copyright = $matches[1];
  }
  if (preg_match("/<copyrightlink>(.+?)<\/copyrightlink>/", $str, $matches)) {
    $copyrightLink = $matches[1];
  }

  @$type = $_GET['type'];
  
  if ($type == 'url') {
    header("Location: $url");
  } else if ($type == 'copyright') {
    echo '{"copyright":"'.$copyright.'"}';
  } else if ($type == 'copyrightlink') {
    header("Location: $copyrightLink");
  } else {
    header("Location: /");
  }
?>