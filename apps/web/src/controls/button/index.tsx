import { Button as BaseButton } from '@base-ui/react/button';

import './button.css';

type ButtonProps = Omit<BaseButton.Props, 'className'> & {
  className?: string;
  variant?: 'outline' | 'primary' | 'ghost' | 'danger';
};

export function Button({ className, variant = 'outline', ...props }: ButtonProps) {
  return (
    <BaseButton
      {...props}
      className={className ? `ui-button ${className}` : 'ui-button'}
      data-variant={variant}
    />
  );
}
