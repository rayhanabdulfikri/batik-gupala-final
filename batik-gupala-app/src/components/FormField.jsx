import { useId, useState } from 'react';
import Icon from './Icons.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

/*
 * Field form dengan id dan name otomatis (menghindari peringatan autofill Chrome).
 * Prop `as` dapat bernilai "input", "select", atau "textarea".
 */
export default function FormField({
  label,
  name,
  error,
  hint,
  as = 'input',
  children,
  ...props
}) {
  const { t } = useLanguage();
  const [isVisible, setIsVisible] = useState(false);
  const generatedId = useId();
  const id = `field-${generatedId.replace(/:/g, '')}`;
  const fieldName = name || id;
  const messageId = `${id}-message`;
  const hasMessage = Boolean(error || hint);

  const fieldProps = {
    id,
    name: fieldName,
    'aria-describedby': hasMessage ? messageId : undefined,
    'aria-invalid': Boolean(error),
    ...props,
  };
  const errorClass = error ? 'is-invalid' : '';

  let control = (
    <input className={`form-control gh-input ${errorClass}`} {...fieldProps} />
  );
  if (props.type === 'password') {
    control = (
      <div className="gh-password">
        <input
          className={`form-control gh-input ${errorClass}`}
          {...fieldProps}
          type={isVisible ? 'text' : 'password'}
        />
        <button
          type="button"
          className="gh-password-toggle"
          onClick={() => setIsVisible(!isVisible)}
          aria-label={isVisible ? t('Sembunyikan kata sandi') : t('Tampilkan kata sandi')}
        >
          <Icon name={isVisible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
    );
  }
  if (as === 'select') {
    control = (
      <select className={`form-select gh-input ${errorClass}`} {...fieldProps}>
        {children}
      </select>
    );
  }
  if (as === 'textarea') {
    control = (
      <textarea
        rows={3}
        className={`form-control gh-input ${errorClass}`}
        {...fieldProps}
      />
    );
  }

  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label gh-label">
        {label}
      </label>
      {control}
      {hasMessage && (
        <div id={messageId} className={error ? 'invalid-feedback d-block' : 'form-text'}>
          {error || hint}
        </div>
      )}
    </div>
  );
}
