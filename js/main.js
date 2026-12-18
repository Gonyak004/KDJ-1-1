const account = 'Gonyak004';
const scrollTopThreshold = 300;
const headerThreshold = 60;
const storageKey = 'gonyak-portfolio-theme';
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const desktop = window.matchMedia('(min-width: 768px)');

const header = document.querySelector('.site-header');
const themeButton = document.querySelector('.theme-toggle');
const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav-links');
const navLinks = document.querySelectorAll('.nav-links a');
const topButton = document.querySelector('.scroll-top');
const sections = document.querySelectorAll('main > section[id]');

const projectGrid = document.querySelector('#project-grid');
const projectStatus = document.querySelector('#project-status');
const projectFilters = document.querySelector('#project-filters');
const retryButton = document.querySelector('#retry-projects');
const form = document.querySelector('.contact-form');
const fields = [...form.querySelectorAll('input, textarea')];
const formSuccess = form.querySelector('.form-success');
const projectState = { status: 'loading', repositories: [], language: '', rateLimited: false };
const validationState = {};

function typeHeroTitle() {
  if (motionPreference.matches) return;

  const title = document.querySelector('#hero-title');
  const lines = [...title.children];
  const sentences = lines.map((line) => line.textContent);
  // Keep the complete title available to screen readers while typing.
  title.setAttribute('aria-label', sentences.join(' '));
  lines.forEach((line) => {
    line.setAttribute('aria-hidden', 'true');
    line.textContent = '';
  });

  function finishTyping() {
    lines.forEach((line, index) => {
      line.textContent = sentences[index];
      line.classList.remove('typing');
    });
  }

  function typeCharacter(index, position = 0) {
    if (motionPreference.matches || document.hidden) return finishTyping();
    const line = lines[index];
    if (position === 0) {
      lines[index - 1]?.classList.remove('typing');
      line.classList.add('typing');
    }
    const sentence = sentences[index];
    const character = sentence[position];
    line.textContent += character;
    if (position + 1 < sentence.length) {
      setTimeout(typeCharacter, character === ' ' ? 55 : 90, index, position + 1);
    } else if (index + 1 < lines.length) {
      setTimeout(typeCharacter, 260, index + 1);
    } else {
      setTimeout(() => line.classList.remove('typing'), 250);
    }
  }

  typeCharacter(0);
}

document.addEventListener('DOMContentLoaded', () => {
  const intro = document.querySelector('.intro');
  if (intro.open) intro.addEventListener('close', typeHeroTitle, { once: true });
  else typeHeroTitle();
});

const readTheme = () => {
  try {
    return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
};

let theme = readTheme();
const renderTheme = () => {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
};

renderTheme();
themeButton.addEventListener('click', () => {
  theme = theme === 'light' ? 'dark' : 'light';
  renderTheme();
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // The toggle still works for the current page if storage is restricted.
  }
});

const setMenuOpen = (open) => {
  nav.classList.toggle('active', open);
  menuButton.setAttribute('aria-expanded', String(open));
};

const closeMenu = () => setMenuOpen(false);
menuButton.addEventListener('click', () => setMenuOpen(!nav.classList.contains('active')));

navLinks.forEach((link) => link.addEventListener('click', () => {
  closeMenu();
  if (!desktop.matches) {
    const target = document.querySelector(link.hash);
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('active')) {
    closeMenu();
    menuButton.focus();
  }
});

desktop.addEventListener('change', closeMenu);

const renderScroll = () => {
  header.classList.toggle('scrolled', window.scrollY >= headerThreshold);
  topButton.hidden = window.scrollY < scrollTopThreshold;

  let current = 'home';
  const headingOffset = header.offsetHeight + 32;
  sections.forEach((section) => {
    if (section.getBoundingClientRect().top <= headingOffset) current = section.id;
  });
  const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
  if (atBottom) current = 'contact';
  navLinks.forEach((link) => {
    if (link.hash === '#' + current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
};

let scrollFrame = 0;
window.addEventListener('scroll', () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    renderScroll();
    scrollFrame = 0;
  });
}, { passive: true });
window.addEventListener('resize', renderScroll);
window.addEventListener('load', renderScroll);
renderScroll();

topButton.addEventListener('click', () => {
  header.querySelector('.wordmark').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: motionPreference.matches ? 'instant' : 'smooth' });
});

if ('IntersectionObserver' in window && !motionPreference.matches) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.classList.remove('pending');
      observer.unobserve(target);
    });
  }, { threshold: 0.2 });

  document.querySelectorAll('.reveal').forEach((section) => {
    if (section.getBoundingClientRect().top < window.innerHeight) return;
    section.classList.add('pending');
    observer.observe(section);
  });
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);

const projectCard = ({ name, description, full_name, language, stargazers_count, updated_at }) => {
  const summary = description?.trim();
  const url = 'https://github.com/' + full_name.split('/').map(encodeURIComponent).join('/');
  const metadata = [
    language,
    updated_at?.slice(0, 10),
    stargazers_count > 0 ? `★ ${stargazers_count}` : '',
  ].filter(Boolean);
  return `
    <article class="card project-card">
      <h3><a href="${escapeHtml(url)}">${escapeHtml(name)} <span aria-hidden="true">↗</span></a></h3>
      ${summary ? `<p>${escapeHtml(summary)}</p>` : ''}
      ${metadata.length ? `<p class="repo-meta">${escapeHtml(metadata.join(' · '))}</p>` : ''}
    </article>
  `;
};

const renderProjects = () => {
  const { status, rateLimited } = projectState;
  projectGrid.setAttribute('aria-busy', String(status === 'loading'));
  retryButton.hidden = status !== 'error';
  projectFilters.hidden = status !== 'success';

  if (status !== 'success') {
    projectGrid.replaceChildren();
    const messages = {
      loading: '프로젝트를 불러오는 중…',
      empty: '표시할 프로젝트가 없습니다.',
      error: '프로젝트를 불러올 수 없습니다.' + (rateLimited ? ' GitHub 요청 한도에 도달했습니다. 잠시 후 다시 시도해주세요.' : ''),
    };
    projectStatus.textContent = messages[status];
    return;
  }

  renderRepositoryList();
};

const renderRepositoryList = () => {
  const { repositories, language } = projectState;
  const visibleRepos = language ? repositories.filter((repo) => repo.language === language) : repositories;
  projectStatus.textContent = `${language || '전체'} 프로젝트 ${visibleRepos.length}개 · 최근 업데이트순`;
  projectGrid.innerHTML = visibleRepos.map(projectCard).join('');
  projectFilters.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  });
};

const buildProjectFilters = (repositories) => {
  const languages = [...new Set(repositories.map(({ language }) => language).filter(Boolean))].sort();
  const buttons = ['', ...languages].map((language) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.classList.add('filter-button');
    button.dataset.language = language;
    button.textContent = language || '전체';
    return button;
  });
  projectFilters.replaceChildren(...buttons);
};

const isOptionalText = (value) => value == null || typeof value === 'string';
const isRepository = (repo) =>
  typeof repo?.name === 'string' && typeof repo.full_name === 'string' &&
  isOptionalText(repo.description) && isOptionalText(repo.language) && isOptionalText(repo.updated_at);

const loadProjects = async () => {
  projectState.status = 'loading';
  projectState.rateLimited = false;
  projectState.language = '';
  renderProjects();
  try {
    const url = `https://api.github.com/users/${account}/repos?sort=updated&per_page=100`;
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      projectState.rateLimited = response.status === 403 || response.status === 429;
      throw new Error(`GitHub returned ${response.status}`);
    }

    const repositories = await response.json();
    if (!Array.isArray(repositories) || !repositories.every(isRepository)) {
      throw new Error('Invalid GitHub response');
    }
    projectState.repositories = repositories;
    projectState.status = repositories.length ? 'success' : 'empty';
    buildProjectFilters(repositories);
  } catch {
    projectState.status = 'error';
  }
  renderProjects();
};

projectFilters.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-language]');
  if (!button) return;
  projectState.language = button.dataset.language;
  renderProjects();
});

retryButton.addEventListener('click', loadProjects);
loadProjects();

const requiredMessages = {
  name: '이름을 입력해주세요.',
  email: '이메일을 입력해주세요.',
  message: '메시지를 입력해주세요.',
};

const validateField = (field) => {
  const { id, value, validity } = field;
  if (!value.trim()) return requiredMessages[id];
  if (validity.typeMismatch) return '올바른 이메일 주소를 입력해주세요.';
  return '';
};

const updateField = (field) => {
  const message = validateField(field);
  validationState[field.id] = message;
  const error = document.getElementById(field.id + '-error');
  error.textContent = message;
  error.hidden = !message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
};

fields.forEach((field) => {
  field.addEventListener('input', () => {
    formSuccess.textContent = '';
    if (Object.hasOwn(validationState, field.id)) updateField(field);
  });
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  formSuccess.textContent = '';
  fields.forEach(updateField);
  const firstInvalid = fields.find((field) => validationState[field.id]);
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }
  formSuccess.textContent = '이름, 이메일, 메시지를 확인했습니다.';
});

document.querySelector('#year').textContent = new Date().getFullYear();
