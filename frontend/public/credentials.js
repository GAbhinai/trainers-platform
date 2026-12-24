const field = document.querySelector('input[name=password]');
const generate = document.getElementById('generate');
generate.addEventListener('click', () => {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  field.value = btoa(String.fromCharCode(...bytes));
  field.type = 'text';
  field.select();
  generate.textContent = 'Generate another password';
});
