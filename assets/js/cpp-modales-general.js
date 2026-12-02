// assets/js/cpp-modales-general.js
(function($) { // Envolvemos en IIFE y pasamos jQuery como $
    'use strict';

    if (typeof cpp === 'undefined') {
        console.error("Error: El objeto 'cpp' (de cpp-core.js) no está definido. El módulo cpp-modales-general.js no puede inicializarse.");
        return;
    }
    cpp.modals = cpp.modals || {}; // Asegura que cpp.modals exista

    cpp.modals.general = {
        init: function() {
            console.log("CPP Modals General Module Initializing...");
            this.bindEvents();
        },

        hideAll: function() {
            const $visibleModal = $('.cpp-modal:visible');
            if (!$visibleModal.length) {
                return;
            }
            // console.log("Cerrando modal visible:", $visibleModal.attr('id'));

            if ($visibleModal.is('#cpp-modal-clase') && cpp.modals.clase && typeof cpp.modals.clase.resetForm === 'function') {
                cpp.modals.clase.resetForm();
            } else if ($visibleModal.is('#cpp-modal-alumnos') && cpp.modals.alumnos && typeof cpp.modals.alumnos.resetForm === 'function') {
                cpp.modals.alumnos.resetForm();
            } else if ($visibleModal.is('#cpp-modal-actividad-evaluable-cuaderno') && cpp.modals.actividades && typeof cpp.modals.actividades.resetForm === 'function') {
                cpp.modals.actividades.resetForm();
            } else if ($visibleModal.is('#cpp-modal-excel-options')) {
                // No necesita reseteo especial
            } else if ($visibleModal.is('#cpp-modal-import-students') && cpp.modals.excel && typeof cpp.modals.excel.resetImportForm === 'function') {
                cpp.modals.excel.resetImportForm();
            }
            
            $visibleModal.fadeOut();
        },

        bindEvents: function() {
            console.log("Binding Modals General events...");

            // ESC Key listener to close top visible modal
            $(document).on('keydown', function(e) {
                if (e.key === 'Escape' || e.keyCode === 27) {
                    const $visibleModal = $('.cpp-modal:visible').last();
                    if ($visibleModal.length) {
                        e.preventDefault();
                        $visibleModal.find('.cpp-modal-close, .cpp-modal-cancel-btn').first().trigger('click');
                    }
                }
            });

            // Al abrir un modal: enfocar el primer campo y recordar dónde estaba el foco.
            // Al cerrarlo: devolver el foco al elemento que lo abrió.
            const observer = new MutationObserver(function(mutations) {
                mutations.forEach(function(mutation) {
                    if (mutation.attributeName !== 'style') return;
                    const target = mutation.target;
                    const $target = $(target);
                    if (!$target.hasClass('cpp-modal')) return;
                    const visible = $target.is(':visible');

                    if (visible && !target._cppWasVisible) {
                        target._cppWasVisible = true;
                        target._cppReturnFocus = document.activeElement;
                        setTimeout(function() {
                            const $firstInput = $target.find('input:visible, select:visible, textarea:visible').filter(function() {
                                return !this.readOnly && !this.disabled && this.type !== 'hidden';
                            }).first();
                            if ($firstInput.length) {
                                $firstInput.trigger('focus');
                            } else {
                                $target.find('button:visible, a[href]:visible').first().trigger('focus');
                            }
                        }, 100);
                    } else if (!visible && target._cppWasVisible) {
                        target._cppWasVisible = false;
                        const ret = target._cppReturnFocus;
                        target._cppReturnFocus = null;
                        if (ret && document.contains(ret) && typeof ret.focus === 'function') {
                            setTimeout(function() { ret.focus(); }, 50);
                        }
                    }
                });
            });

            const prepareModal = function(el) {
                if (el._cppObserved) return;
                el._cppObserved = true;
                el.setAttribute('role', 'dialog');
                el.setAttribute('aria-modal', 'true');
                const heading = el.querySelector('h1, h2, h3');
                if (heading) {
                    if (!heading.id) {
                        heading.id = (el.id || 'cpp-modal-' + Math.random().toString(36).slice(2, 8)) + '-titulo';
                    }
                    el.setAttribute('aria-labelledby', heading.id);
                }
                observer.observe(el, { attributes: true, attributeFilter: ['style'] });
            };
            $('.cpp-modal').each(function() { prepareModal(this); });

            // Mantener el foco dentro del modal abierto al usar Tab / Mayús+Tab.
            $(document).on('keydown', function(e) {
                if (e.key !== 'Tab') return;
                const $modal = $('.cpp-modal:visible').last();
                if (!$modal.length) return;
                const focusables = $modal.find('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]')
                    .filter(':visible')
                    .filter(function() { return !this.disabled && this.type !== 'hidden'; })
                    .toArray();
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const inside = $modal[0].contains(document.activeElement);
                if (e.shiftKey && (document.activeElement === first || !inside)) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
                    e.preventDefault();
                    first.focus();
                }
            });

            // Botones que solo muestran un icono: darles nombre accesible a partir de su "title".
            const labelIconButtons = function(root) {
                $(root).find('button[title]:not([aria-label]), a[title]:not([aria-label])').each(function() {
                    if (!$.trim($(this).text())) {
                        this.setAttribute('aria-label', this.getAttribute('title'));
                    }
                });
            };
            labelIconButtons(document.body);
            let labelTimer = null;
            const bodyObserver = new MutationObserver(function(mutations) {
                mutations.forEach(function(m) {
                    m.addedNodes.forEach(function(node) {
                        if (node.nodeType === 1 && node.classList && node.classList.contains('cpp-modal')) {
                            prepareModal(node);
                        }
                    });
                });
                clearTimeout(labelTimer);
                labelTimer = setTimeout(function() {
                    labelIconButtons(document.body);
                    $('.cpp-modal').each(function() { prepareModal(this); });
                }, 300);
            });
            bodyObserver.observe(document.body, { childList: true, subtree: true });
            
            $(document).on('click', '.cpp-modal-close, .cpp-modal-cancel-btn', function(e) {
                e.preventDefault();
                e.stopPropagation();

                const $modal = $(this).closest('.cpp-modal');
                if (cpp.tutorial && cpp.tutorial.isActive) {
                    if ($modal.is('#cpp-modal-alumnos') && cpp.tutorial.currentStep === 7) {
                        cpp.tutorial.nextStep();
                    } else if ($modal.is('#cpp-modal-actividad-evaluable-cuaderno') && (cpp.tutorial.currentStep === 9 || cpp.tutorial.currentStep === 10)) {
                        cpp.tutorial.end();
                    }
                }

                cpp.modals.general.hideAll();
            });

            // Se comenta esta sección para evitar que el modal se cierre al hacer clic fuera.
            // El comportamiento deseado es que solo se cierre con el botón X.
            // $(document).on('click', '.cpp-modal', function(event) {
            //     if ($(event.target).is('.cpp-modal')) {
            //         cpp.modals.general.hideAll();
            //     }
            // });
        }
    };

})(jQuery);