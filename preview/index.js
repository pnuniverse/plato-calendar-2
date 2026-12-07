import { createCalendar } from '../scripts/calendar';
import { Assignment, ASSIGNMENT_TYPE } from '../scripts/getInfo';

const mount = document.querySelector('#calendar');
const slider = document.querySelector('#progress');
const replay = document.querySelector('#replay');

async function startPreview() {
  const calendar = await createCalendar((path) => path);
  const today = new Date();
  const due = (day) => new Date(today.getFullYear(), today.getMonth(), day, 23, 59);
  const { HOMEWORK, VIDEO, QUIZ } = ASSIGNMENT_TYPE;
  const samples = [
    new Assignment('명령어 분석 과제', null, due(8), HOMEWORK, false, '1', 3, '컴퓨터구조'),
    new Assignment('파이프라인 강의', null, due(8), VIDEO, true, '1', 3, '컴퓨터구조'),
    new Assignment('트리 순회 퀴즈', null, due(19), QUIZ, false, '2', 4, '자료구조'),
  ];
  calendar.element.setAttribute('open', '');
  mount.append(calendar.element);
  calendar.setAssignments(samples, new Date(today.getTime() - 5 * 60_000));

  let timer;
  function play() {
    window.clearInterval(timer);
    const steps = [20, 45, 80, 100];
    calendar.showSyncing();
    slider.value = '0';
    let index = 0;
    timer = window.setInterval(() => {
      const percent = steps[index++];
      slider.value = String(percent);
      if (percent === 100) {
        window.clearInterval(timer);
        calendar.setAssignments(samples, new Date());
      } else {
        calendar.setSyncProgress(percent);
      }
    }, 1100);
  }

  slider.addEventListener('input', () => {
    window.clearInterval(timer);
    calendar.showSyncing();
    calendar.setSyncProgress(slider.valueAsNumber);
  });
  replay.addEventListener('click', play);
  slider.disabled = replay.disabled = false;
  play();
}

startPreview().catch((error) => {
  mount.textContent = '캘린더 미리보기를 불러오지 못했습니다.';
  console.error(error);
});
