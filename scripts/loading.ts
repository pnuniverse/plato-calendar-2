class Loading {
  static show() {
    const loader = document.createElement('span');
    loader.className = 'loader';
    document.querySelector('#plato_calendar-container .calendar-content')?.appendChild(loader);
  }

  static hide() {
    document.querySelector('#plato_calendar-container .calendar-content > .loader')?.remove();
  }
}

export default Loading;
