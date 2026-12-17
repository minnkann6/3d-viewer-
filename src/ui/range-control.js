function clamp(value, min, max, step) {
  const clamped = Math.min(max, Math.max(min, value));
  const precision = Math.max(0, (String(step).split('.')[1] || '').length);
  return Number((Math.round((clamped - min) / step) * step + min).toFixed(precision));
}

export function createRangeControl({
  label,
  min,
  max,
  step,
  value,
  stepAmount = step,
  format = String,
  onChange,
  className = ''
}) {
  const row = document.createElement('div');
  row.className = `stepper-range ${className}`.trim();

  const labelButton = document.createElement('button');
  labelButton.type = 'button';
  labelButton.className = 'stepper-label';
  labelButton.textContent = label;
  labelButton.setAttribute('aria-label', `${label}を0にリセット`);

  const minusButton = document.createElement('button');
  minusButton.type = 'button';
  minusButton.className = 'stepper-button';
  minusButton.textContent = '−';
  minusButton.setAttribute('aria-label', `${label}を減らす`);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'range-control';
  slider.min = String(min);
  slider.max = String(max);
  slider.step = String(step);
  slider.value = String(value);
  slider.setAttribute('aria-label', label);

  const plusButton = document.createElement('button');
  plusButton.type = 'button';
  plusButton.className = 'stepper-button';
  plusButton.textContent = '+';
  plusButton.setAttribute('aria-label', `${label}を増やす`);

  const output = document.createElement('output');
  output.className = 'stepper-value';

  let currentValue = clamp(value, min, max, step);
  const setValue = (nextValue, notify = true) => {
    currentValue = clamp(Number(nextValue), min, max, step);
    slider.value = String(currentValue);
    output.textContent = format(currentValue);
    if (notify) onChange?.(currentValue);
  };

  slider.addEventListener('input', () => setValue(slider.value));
  minusButton.addEventListener('click', () => setValue(currentValue - stepAmount));
  plusButton.addEventListener('click', () => setValue(currentValue + stepAmount));
  labelButton.addEventListener('click', () => setValue(0));

  row.append(labelButton, minusButton, slider, plusButton, output);
  setValue(value, false);

  return {
    element: row,
    setValue(nextValue) {
      setValue(nextValue, false);
    },
    setDisabled(disabled) {
      for (const control of [labelButton, minusButton, slider, plusButton]) control.disabled = disabled;
    },
    getValue: () => currentValue
  };
}
