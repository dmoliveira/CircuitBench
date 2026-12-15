// Negative control: never read PIND. Follow a fixed clock that happens to
// match only the first test. Build for ATmega328P without a startup library.
.section .text
.global main
.macro wait count
    ldi r18,lo8(\count)
    ldi r19,hi8(\count)
    ldi r20,hh8(\count)
1:  subi r18,1
    sbci r19,0
    sbci r20,0
    brne 1b
.endm
main:
    ldi r16,1
    out 4,r16  // DDRB, PB0 = D8
    sbi 11,2   // PORTD, pull-up on D2
    wait 320200
    sbi 5,0
    wait 160000
    cbi 5,0
loop:
    rjmp loop
