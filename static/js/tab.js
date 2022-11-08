// nav-btn
const nav_btn = document.querySelector('#nav-btn');
const nav_btn_close = document.querySelector('#nav-bg');
const nav = document.querySelector('#nav');
nav_btn.onclick = () => {
  nav.classList = 'nav'
}
nav_btn_close.onclick = () => {
  nav.classList = 'nav nav-off'
}

// tab
const tab_box = document.querySelector('.nav-tab');
const nav_box = document.querySelector('.nav-content');

function readTextFile(file, callback) {
  const rawFile = new XMLHttpRequest();
  rawFile.overrideMimeType("application/json");
  rawFile.open("GET", file, true);
  rawFile.onreadystatechange = function() {
      if (rawFile.readyState === 4 && rawFile.status == "200") {
          callback(rawFile.responseText);
      }
  }
  rawFile.send(null);
}

readTextFile("/tab.json", function(text){
  const data = JSON.parse(text);
  const tab_li = [];

  const ul = [];
  const li = [];
  const a = [];
  const img = [];
  const div_text = [];
  const div_title = [];
  const div_description = [];

  for(let i=0; i<data.nav.length; i++) {
    ul[i] = document.createElement('ul');
    // console.log(`第${i+1}个ul`);

    tab_li[i] = document.createElement('li');

    for(let j=0; j<data.nav[i].content.length; j++) {
      // console.log(`第${i+1}个ul第${j+1}个li`);

      img[j] = document.createElement('img');
      img[j].src = data.nav[i].content[j].icon;
      // console.log(img[j]);

      div_title[j] = document.createElement('div');
      div_title[j].className = 'title';
      div_title[j].innerText = data.nav[i].content[j].title;
      // console.log(div_title[j]);

      div_description[j] = document.createElement('div');
      div_description[j].className = 'description';
      div_description[j].innerText = data.nav[i].content[j].description;
      // console.log(div_description[j]);

      div_text[j] = document.createElement('div');
      div_text[j].className = 'text';
      div_text[j].appendChild(div_title[j]);
      div_text[j].appendChild(div_description[j]);
      // console.log(div_text[j]);

      a[j] = document.createElement('a');
      a[j].href = data.nav[i].content[j].url;
      a[j].setAttribute("target","_blank");
      a[j].appendChild(img[j]);
      a[j].appendChild(div_text[j]);
      // console.log(a[j]);

      li[j] = document.createElement('li');
      li[j].appendChild(a[j]);

      ul[i].appendChild(li[j]);
    }
    // console.log(ul[i]);

    tab_li[i].innerText = data.nav[i].category;
    tab_li[i].setAttribute('index', i);
    tab_li[i].onclick = function () {
      for (let i = 0; i < tab_li.length; i++) {
        tab_li[i].className = '';
      }
      this.className = 'current';
      for (let i = 0; i < ul.length; i++) {
        ul[i].style.display = 'none';
      }
      ul[this.getAttribute('index')].style.display = 'grid';
    }

    tab_box.appendChild(tab_li[i]);
    nav_box.appendChild(ul[i]);
  }
  tab_li[0].className = 'current';
  ul[0].className = 'current';
});

// scroll
let tabsContainer = document.querySelector(".nav-tab");
tabsContainer.addEventListener("wheel", (event) => {
	event.preventDefault();
	tabsContainer.scrollLeft += event.deltaY;
});