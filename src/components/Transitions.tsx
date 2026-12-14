import React from 'react';

export interface FadeTransitionProps {
  show: boolean;
  children: React.ReactNode;
  className?: string;
}

export const FadeTransition: React.FC<FadeTransitionProps> = ({
  show,
  children,
  className = '',
}) => {
  if (!show) return null;
  return (
    <div
      className={`transition-all duration-200 ease-out animate-in fade-in ${className}`}
    >
      {children}
    </div>
  );
};
